import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Download, Pencil, Plus, Printer, QrCode, Save, Trash2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { renderToStaticMarkup } from 'react-dom/server';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import { useNotificacion } from './NotificacionContext';

const mesaVacia = () => ({ nombre: '', descripcion: '', grupo_id: '', orden: 0, activo: true });
const grupoVacio = () => ({ nombre: '', descripcion: '', ubicacion_id: '', orden: 0 });
const urlMesa = (mesa) => `${window.location.origin}/catalogo-qr/${mesa.public_token}`;
const campo = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';

export default function RestauranteMesas() {
  const { id: empresaId } = useEmpresaInfo();
  const { notificar } = useNotificacion();
  const [datos, setDatos] = useState({ catalogos: [], mesas: [], grupos: [], ubicaciones: [] });
  const [catalogoId, setCatalogoId] = useState('');
  const [tab, setTab] = useState('mesas');
  const [filtro, setFiltro] = useState('');
  const [busquedaTabla, setBusquedaTabla] = useState('');
  const [limiteTabla, setLimiteTabla] = useState(25);
  const [columnasCompactas, setColumnasCompactas] = useState(false);
  const [edicion, setEdicion] = useState(null);
  const [qr, setQr] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    if (!empresaId) return;
    setCargando(true);
    const respuestas = await Promise.all([
      supabase.from('catalogos_qr').select('id,nombre,estado').eq('empresa_id', empresaId).eq('tipo_catalogo', 'restaurante').order('nombre'),
      supabase.from('catalogos_qr_mesas').select('id,empresa_id,catalogo_id,nombre,public_token,activo,grupo_id,descripcion,orden').eq('empresa_id', empresaId).order('orden').order('nombre'),
      supabase.from('restaurante_grupos_mesas').select('*').eq('empresa_id', empresaId).order('orden').order('nombre'),
      supabase.from('ubicaciones_comerciales').select('id,nombre').eq('empresa_id', empresaId).eq('activo', true).order('nombre'),
    ]);
    const fallo = respuestas.find((r) => r.error)?.error;
    setError(fallo ? `No se pudieron cargar las mesas y grupos. Verificá las migraciones de Restaurante. ${fallo.message}` : '');
    if (!fallo) {
      const [catalogos, mesas, grupos, ubicaciones] = respuestas.map((r) => r.data || []);
      setDatos({ catalogos, mesas, grupos, ubicaciones });
      setCatalogoId((actual) => catalogos.some((c) => c.id === actual) ? actual : catalogos.find((c) => c.estado === 'Activo')?.id || catalogos[0]?.id || '');
    }
    setCargando(false);
  }, [empresaId]);
  useEffect(() => { cargar(); }, [cargar]);

  const editar = (tipo, registro) => setEdicion({ tipo, valores: { ...(tipo === 'mesa' ? mesaVacia() : grupoVacio()), ...registro } });
  const cambiar = (clave, valor) => setEdicion((actual) => ({ ...actual, valores: { ...actual.valores, [clave]: valor } }));
  const guardar = async (event) => {
    event.preventDefault();
    if (!empresaId || !edicion || !edicion.valores.nombre.trim()) return;
    const { tipo, valores } = edicion;
    if (tipo === 'mesa' && !catalogoId && !valores.id) return;
    const orden = Number(valores.orden);
    if (!Number.isInteger(orden) || orden < 0) return notificar.error('El orden debe ser un entero positivo o cero.');
    const base = { nombre: valores.nombre.trim(), descripcion: valores.descripcion.trim(), orden };
    const cambios = tipo === 'mesa'
      ? { ...base, grupo_id: valores.grupo_id || null, activo: valores.activo }
      : { ...base, ubicacion_id: valores.ubicacion_id || null };
    const tabla = tipo === 'mesa' ? 'catalogos_qr_mesas' : 'restaurante_grupos_mesas';
    setGuardando(true);
    const consulta = valores.id
      ? supabase.from(tabla).update(cambios).eq('id', valores.id).eq('empresa_id', empresaId)
      : supabase.from(tabla).insert({ ...cambios, empresa_id: empresaId, ...(tipo === 'mesa' ? { catalogo_id: catalogoId } : {}) });
    const { error: fallo } = await consulta.select('id').single();
    setGuardando(false);
    if (fallo) return notificar.error(`No se pudo guardar: ${fallo.message}`);
    setEdicion(null);
    await cargar();
    notificar.exito(tipo === 'mesa' ? 'Mesa guardada.' : 'Grupo guardado.');
  };
  const borrarGrupo = async (grupo) => {
    if (!window.confirm(`¿Eliminar el grupo «${grupo.nombre}»? Las mesas quedarán sin grupo.`)) return;
    const { error: fallo } = await supabase.from('restaurante_grupos_mesas').delete().eq('id', grupo.id).eq('empresa_id', empresaId).select('id').single();
    if (fallo) return notificar.error(`No se pudo eliminar: ${fallo.message}`);
    await cargar();
  };
  const copiar = async (mesa) => {
    try { await navigator.clipboard.writeText(urlMesa(mesa)); notificar.exito('Enlace copiado.'); }
    catch { notificar.error('No se pudo copiar el enlace.'); }
  };
  const svgMesa = (mesa) => renderToStaticMarkup(<QRCodeSVG value={urlMesa(mesa)} size={720} level="H" includeMargin />);
  const descargar = (mesa) => {
    const url = URL.createObjectURL(new Blob([svgMesa(mesa)], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = url; a.download = `qr-${mesa.nombre.replace(/[^a-z0-9]+/gi, '-')}.svg`; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const imprimir = (mesa) => {
    const ventana = window.open('', '_blank', 'width=480,height=600');
    if (!ventana) return notificar.error('Permití las ventanas emergentes para imprimir.');
    const titulo = ventana.document.createElement('h1');
    titulo.textContent = mesa.nombre;
    ventana.document.body.style.textAlign = 'center';
    ventana.document.body.append(titulo);
    const codigo = ventana.document.createElement('div');
    codigo.innerHTML = svgMesa(mesa);
    ventana.document.body.append(codigo);
    ventana.focus(); ventana.print();
  };
  const mesas = datos.mesas.filter((m) => m.catalogo_id === catalogoId && (!filtro || m.grupo_id === filtro));
  const grupos = datos.grupos;
  const etiquetaGrupo = (id) => grupos.find((g) => g.id === id)?.nombre || 'Sin grupo';
  const etiquetaUbicacion = (id) => datos.ubicaciones.find((u) => u.id === id)?.nombre || 'Todas las ubicaciones';
  const registrosTabla = (tab === 'mesas' ? mesas : grupos).filter(r => (r.nombre + ' ' + (r.descripcion || '') + ' ' + (tab === 'mesas' ? etiquetaGrupo(r.grupo_id) : etiquetaUbicacion(r.ubicacion_id))).toLocaleLowerCase('es').includes(busquedaTabla.trim().toLocaleLowerCase('es')));
  const exportarTabla = async (tipo) => {
    const XLSX = await import('xlsx');
    const filas = registrosTabla.map(r => ({ Nombre: r.nombre, [tab === 'mesas' ? 'Grupo' : 'Ubicación']: tab === 'mesas' ? etiquetaGrupo(r.grupo_id) : etiquetaUbicacion(r.ubicacion_id), Descripción: r.descripcion || '', Orden: r.orden, Estado: tab === 'mesas' ? (r.activo ? 'Activa' : 'Inactiva') : '' }));
    const hoja = XLSX.utils.json_to_sheet(filas);
    if (tipo === 'csv') { const blob = new Blob(['\ufeff' + XLSX.utils.sheet_to_csv(hoja)], {type:'text/csv;charset=utf-8'}); const url = URL.createObjectURL(blob); const enlace=document.createElement('a'); enlace.href=url; enlace.download=tab+'-restaurante.csv'; enlace.click(); URL.revokeObjectURL(url); }
    else { const libro=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(libro,hoja,tab); XLSX.writeFile(libro,tab+'-restaurante.xlsx'); }
  };

  return <section className="restaurant-admin restaurant-mesas w-full space-y-4 p-3">
    <header className="restaurant-page-heading">
      <h1>Mesas</h1><span>Administrá las mesas y grupos del restaurante</span>
      <Link to="/restaurante/catalogos" className="rounded-lg border bg-white px-3 py-2 text-sm font-bold">Carta online</Link>
    </header>
    <div className="flex gap-2 border-b">{[['mesas','Mesas'],['grupos','Grupos de mesa']].map(([id, nombre]) =>
      <button key={id} type="button" onClick={() => setTab(id)} className={`px-4 py-2 text-sm font-bold ${tab === id ? 'border-b-2 border-orange-600 text-orange-700' : 'text-slate-600'}`}>{nombre}</button>)}</div>
    {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error} <Link to="/restaurante/catalogos" className="underline">Abrir catálogo</Link></p>}
    {cargando ? <p>Cargando…</p> : !error && <>
      <div className="flex flex-wrap items-end gap-3">
        {tab === 'mesas' && <>
          <label className="text-sm font-bold">Catálogo<select className={campo} value={catalogoId} onChange={(e) => { setCatalogoId(e.target.value); setFiltro(''); }}>
            {!datos.catalogos.length && <option value="">Sin catálogos</option>}
            {datos.catalogos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select></label>
          <label className="text-sm font-bold">Grupo<select className={campo} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todos</option>{grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
          </select></label>
        </>}
        <button type="button" disabled={tab === 'mesas' && !catalogoId} onClick={() => editar(tab === 'mesas' ? 'mesa' : 'grupo', {})} className="ml-auto inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16}/>Agregar {tab === 'mesas' ? 'mesa' : 'grupo'}</button>
      </div>
      <div className="restaurant-data-panel">
        <div className="restaurant-table-toolbar">
          <label>Mostrar <select value={limiteTabla} onChange={e => setLimiteTabla(Number(e.target.value))}>{[10,25,50,100].map(n => <option key={n}>{n}</option>)}</select> entradas</label>
          <div className="restaurant-export-actions"><button type="button" onClick={() => exportarTabla('csv')}>Exportar a CSV</button><button type="button" onClick={() => exportarTabla('excel')}>Exportar a Excel</button><button type="button" onClick={() => window.print()}>Imprimir / PDF</button><button type="button" aria-pressed={columnasCompactas} onClick={() => setColumnasCompactas(v => !v)}>Visibilidad de columnas</button></div>
          <input aria-label="Buscar mesas y grupos" placeholder="Buscar ..." value={busquedaTabla} onChange={e => setBusquedaTabla(e.target.value)}/>
        </div>
        <div className="overflow-x-auto"><table className={`restaurant-data-table w-full text-left text-sm ${columnasCompactas ? 'restaurant-columns-compact' : ''}`}><thead className="bg-slate-100 text-xs uppercase text-slate-600"><tr>
          <th className="p-3">Nombre</th><th className="p-3">{tab === 'mesas' ? 'Grupo' : 'Ubicación'}</th><th className="p-3">Descripción</th><th className="p-3">Orden</th><th className="p-3">{tab === 'mesas' ? 'Estado' : 'Mesas'}</th><th className="p-3">Acciones</th>
        </tr></thead><tbody className="divide-y">
          {registrosTabla.slice(0, limiteTabla).map((r) => <tr key={r.id}>
            <td className="p-3 font-bold">{r.nombre}</td><td className="p-3">{tab === 'mesas' ? etiquetaGrupo(r.grupo_id) : etiquetaUbicacion(r.ubicacion_id)}</td>
            <td className="p-3">{r.descripcion || '—'}</td><td className="p-3">{r.orden}</td>
            <td className="p-3">{tab === 'mesas' ? r.activo ? 'Activa' : 'Inactiva' : datos.mesas.filter((m) => m.grupo_id === r.id).length}</td>
            <td className="p-3"><div className="flex gap-1">
              <button type="button" title="Editar" onClick={() => editar(tab === 'mesas' ? 'mesa' : 'grupo', r)} className="rounded border p-2"><Pencil size={16}/></button>
              {tab === 'mesas' ? <button type="button" title="Ver QR" onClick={() => setQr(r)} className="rounded border p-2"><QrCode size={16}/></button>
                : <button type="button" title="Eliminar grupo" onClick={() => borrarGrupo(r)} className="rounded border p-2 text-rose-700"><Trash2 size={16}/></button>}
            </div></td>
          </tr>)}
          {!registrosTabla.length && <tr><td colSpan="6" className="p-8 text-center text-slate-500">No hay registros para mostrar.</td></tr>}
        </tbody></table></div>
        <div className="restaurant-table-pagination">{registrosTabla.length} entradas{registrosTabla.length > limiteTabla && <span> · Mostrando las primeras {limiteTabla}</span>}</div>
      </div>
    </>}
    {edicion && <div className="restaurant-modal-backdrop fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4">
      <form onSubmit={guardar} className="restaurant-modal w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between"><h2 className="text-lg font-black">{edicion.valores.id ? 'Editar' : 'Agregar'} {edicion.tipo}</h2><button type="button" onClick={() => setEdicion(null)} aria-label="Cerrar"><X size={18}/></button></div>
        <label className="block text-sm font-bold">Nombre<input required maxLength={60} className={campo} value={edicion.valores.nombre} onChange={(e) => cambiar('nombre', e.target.value)}/></label>
        <label className="block text-sm font-bold">Descripción<textarea maxLength={500} className={campo} value={edicion.valores.descripcion} onChange={(e) => cambiar('descripcion', e.target.value)}/></label>
        <label className="block text-sm font-bold">Orden<input type="number" min="0" step="1" required className={campo} value={edicion.valores.orden} onChange={(e) => cambiar('orden', e.target.value)}/></label>
        {edicion.tipo === 'mesa' ? <>
          <label className="block text-sm font-bold">Grupo<select className={campo} value={edicion.valores.grupo_id || ''} onChange={(e) => cambiar('grupo_id', e.target.value)}><option value="">Sin grupo</option>{grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edicion.valores.activo} onChange={(e) => cambiar('activo', e.target.checked)}/>Mesa activa</label>
        </> : <label className="block text-sm font-bold">Ubicación<select className={campo} value={edicion.valores.ubicacion_id || ''} onChange={(e) => cambiar('ubicacion_id', e.target.value)}><option value="">Todas las ubicaciones</option>{datos.ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></label>}
        <button disabled={guardando} className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 font-bold text-white"><Save size={16}/>Guardar</button>
      </form>
    </div>}
    {qr && <div className="restaurant-modal-backdrop fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4">
      <section className="w-full max-w-sm space-y-3 rounded-xl bg-white p-5 text-center shadow-xl">
        <div className="flex items-center justify-between"><h2 className="font-black">QR · {qr.nombre}</h2><button type="button" onClick={() => setQr(null)} aria-label="Cerrar"><X size={18}/></button></div>
        <QRCodeSVG value={urlMesa(qr)} size={220} level="H" includeMargin className="mx-auto max-w-full"/>
        <div className="flex flex-wrap justify-center gap-2">{[[Copy,'Copiar',copiar],[Download,'Descargar',descargar],[Printer,'Imprimir',imprimir]].map(([Icon, nombre, accion]) => <button key={nombre} type="button" onClick={() => accion(qr)} className="inline-flex items-center gap-1 rounded border px-2 py-2 text-xs font-bold"><Icon size={15}/>{nombre}</button>)}</div>
      </section>
    </div>}
  </section>;
}
