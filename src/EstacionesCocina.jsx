import { printKitchenTicket } from './utils/escposPrinter';
import { idImpresora } from './utils/restauranteImpresion';
import { useEffect, useState } from 'react';
import { ChefHat, Plus, Save, Trash2, Copy, Printer } from 'lucide-react';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import { notificarConfiguracionEmpresaActualizada, useConfiguracionEmpresa } from './utils/useConfiguracionEmpresa';
import { useNotificacion } from './NotificacionContext';

export default function EstacionesCocina() {
  const { id: empresaId } = useEmpresaInfo();
  const { ajustes, cargando } = useConfiguracionEmpresa(empresaId);
  const { notificar } = useNotificacion();
  const [estaciones, setEstaciones] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [impresoras, setImpresoras] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [destinosCopia, setDestinosCopia] = useState({});
  const [probando, setProbando] = useState(null);
  const [estacionActiva, setEstacionActiva] = useState(null);
  const [respaldo, setRespaldo] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [limite, setLimite] = useState(25);
  const [nombreEmpresa, setNombreEmpresa] = useState('PyPos');

  useEffect(() => {
    setEstaciones(Array.isArray(ajustes.restaurante_estaciones) ? ajustes.restaurante_estaciones : []);
  }, [ajustes.restaurante_estaciones]);

  useEffect(() => {
    if (!empresaId) return;
    let vigente = true;
    Promise.all([
      supabase.from('ubicaciones_comerciales').select('id,nombre').eq('empresa_id', empresaId).eq('activo', true).order('nombre'),
      supabase.from('usuarios').select('auth_user_id,nombre,apellido').eq('empresa_id', empresaId).eq('activo', true).eq('permitir_acceso', true).order('nombre'),
      supabase.from('empresas').select('configuracion,nombre').eq('id', empresaId).maybeSingle(),
    ]).then(([u, p, e]) => {
      if (!vigente) return;
      if (u.error || p.error || e.error) return notificar.error('No se pudieron cargar todos los datos de las estaciones.');
      setNombreEmpresa(e.data?.nombre || 'PyPos');
      setUbicaciones(u.data || []); setUsuarios(p.data || []);
      let config = e.data?.configuracion;
      if (!config) {
        try { config = JSON.parse(localStorage.getItem(`pypos-config-empresa-${empresaId}`) || '{}'); } catch { config = {}; }
      }
      const lista = config?.modulos?.printers || config?.extra?.printers || [];
      setImpresoras(Array.isArray(lista) ? lista.filter((p) => p.connection === 'Network' && p.ip) : []);
    });
    supabase.from('productos').select('categoria').eq('empresa_id', empresaId).eq('activo', true).then(({ data, error }) => {
      if (!vigente) return;
      if (error) return notificar.error(`No se pudieron cargar las categorías de productos: ${error.message}`);
      setCategorias([...new Set((data || []).map((item) => item.categoria?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')));
    });
    return () => { vigente = false; };
  }, [empresaId]);


  const editar = (id, cambios) => setEstaciones((actuales) => actuales.map((estacion) => estacion.id === id ? { ...estacion, ...cambios } : estacion));
  const abrir = (id = null) => {
    setRespaldo(estaciones);
    if (id) setEstacionActiva(id);
    else {
      const nueva = { id: crypto.randomUUID(), nombre: '', categorias: [], ubicacion_id: '', descripcion: '', usuarios: [], impresora_id: '', impresion_pausada: false };
      setEstaciones([...estaciones, nueva]); setEstacionActiva(nueva.id);
    }
  };
  const cerrar = () => { if (respaldo) setEstaciones(respaldo); setEstacionActiva(null); setRespaldo(null); };
  const copiar = (estacion) => {
    const destino = destinosCopia[estacion.id];
    if (!destino || destino === estacion.ubicacion_id) return notificar.error('Elegí otra ubicación.');
    const ocupadas = new Set(estaciones.filter((e) => e.ubicacion_id === destino).flatMap((e) => e.categorias || []));
    if ((estacion.categorias || []).some((c) => ocupadas.has(c))) return notificar.error('La ubicación de destino ya tiene categorías de esta estación asignadas.');
    setEstaciones((actuales) => [...actuales, { ...estacion, id: crypto.randomUUID(), ubicacion_id: destino, usuarios: [], impresora_id: '' }]);
    setDestinosCopia((actual) => ({ ...actual, [estacion.id]: '' }));
    notificar.exito('Estación copiada al borrador. Revisá personal e impresora y guardá los cambios.');
  };
  const probar = async (estacion) => {
    const impresora = estacion.impresora_id ? impresoras.find((p) => idImpresora(p) === String(estacion.impresora_id)) : impresoras.find((p) => p.is_default);
    if (!impresora) return notificar.error('Configurá una impresora de red para esta estación o como predeterminada.');
    setProbando(estacion.id);
    try {
      await printKitchenTicket(impresora, { numero_pedido: 'PRUEBA', estacion_nombre: estacion.nombre, items: [{ nombre: 'Ticket de prueba', cantidad: 1 }] }, { nombre: nombreEmpresa });
      notificar.exito('Ticket enviado al puente de impresión.');
    } catch (e) { notificar.error('No se pudo enviar el ticket: '+e.message); }
    finally { setProbando(null); }
  };
  const guardar = async (event, lista = estaciones) => {
    event.preventDefault();
    if (lista.some((estacion) => !estacion.nombre.trim() || !(estacion.categorias || []).length)) return notificar.error('Cada estación necesita un nombre y al menos una categoría.');
    const asignadas = lista.flatMap((estacion) => (estacion.categorias || []).map((c) => `${estacion.ubicacion_id || 'general'}:${c}`));
    if (new Set(asignadas).size !== asignadas.length) return notificar.error('Asigná cada categoría a una sola estación por ubicación.');
    setGuardando(true);
    const { data: empresa, error: leerError } = await supabase.from('empresas').select('configuracion').eq('id', empresaId).maybeSingle();
    if (leerError || !empresa) { setGuardando(false); return notificar.error(`No se pudo leer la configuración de la empresa: ${leerError?.message || 'Empresa no encontrada'}`); }
    const configuracion = empresa.configuracion && typeof empresa.configuracion === 'object' ? empresa.configuracion : {};
    const { error } = await supabase.from('empresas').update({ configuracion: { ...configuracion, version: 1, ajustes: { ...(configuracion.ajustes || {}), restaurante_estaciones: lista.map((estacion) => ({ ...estacion, nombre: estacion.nombre.trim() })) } } }).eq('id', empresaId);
    setGuardando(false);
    if (error) return notificar.error(`No se pudieron guardar las estaciones: ${error.message}`);
    notificarConfiguracionEmpresaActualizada(empresaId);
    notificar.exito('Estaciones de cocina guardadas.');
    setEstaciones(lista);
    return true;
  };

  const filtradas = estaciones.filter(e => (e.nombre + ' ' + (e.descripcion || '')).toLowerCase().includes(busqueda.toLowerCase()));
  const exportar = async (tipo) => {
    const XLSX = await import('xlsx');
    const filas = filtradas.map(e => ({ Estación: e.nombre, Ubicación: ubicaciones.find(u => String(u.id) === String(e.ubicacion_id))?.nombre || 'Todas', Impresora: impresoras.find(p => idImpresora(p) === String(e.impresora_id))?.name || '', Descripción: e.descripcion || '', Personal: (e.usuarios || []).map(id => { const u = usuarios.find(x => x.auth_user_id === id); return u ? u.nombre + ' ' + u.apellido : ''; }).join(', '), Impresión: e.impresion_pausada ? 'Pausada' : 'Activa' }));
    const hoja = XLSX.utils.json_to_sheet(filas);
    if (tipo === 'csv') { const blob = new Blob(['\ufeff' + XLSX.utils.sheet_to_csv(hoja)], {type:'text/csv;charset=utf-8'}); const url = URL.createObjectURL(blob); const enlace = document.createElement('a'); enlace.href = url; enlace.download = 'estaciones.csv'; enlace.click(); URL.revokeObjectURL(url); }
    else { const libro = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(libro, hoja, 'Estaciones'); XLSX.writeFile(libro, 'estaciones.xlsx'); }
  };
  return <section className="restaurant-data-panel">
    <header className="restaurant-panel-header"><strong>Todas las estaciones</strong><button type="button" onClick={() => abrir()} className="restaurant-add">+ Añadir</button></header>
    <div className="restaurant-table-toolbar">
      <label>Mostrar <select value={limite} onChange={e => setLimite(Number(e.target.value))}>{[10,25,50,100].map(n => <option key={n}>{n}</option>)}</select> entradas</label>
      <div className="restaurant-export-actions"><button onClick={() => exportar('csv')}>Exportar a CSV</button><button onClick={() => exportar('excel')}>Exportar a Excel</button><button onClick={() => window.print()}>Imprimir / PDF</button></div>
      <input aria-label="Buscar estaciones" placeholder="Buscar ..." value={busqueda} onChange={e => setBusqueda(e.target.value)}/>
    </div>
    <div className="overflow-x-auto"><table className="restaurant-data-table"><thead><tr>{['Estación','Ubicación','Impresora','Descripción','Quién trabaja','Impresión','Acción'].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>
      {filtradas.slice(0,limite).map(e => <tr key={e.id}><td>{e.nombre}</td><td>{ubicaciones.find(u => String(u.id) === String(e.ubicacion_id))?.nombre || 'Todas'}</td><td>{impresoras.find(p => idImpresora(p) === String(e.impresora_id))?.name || 'Predeterminada'}</td><td>{e.descripcion || ''}</td><td>{(e.usuarios || []).length}</td><td>{e.impresion_pausada ? 'Pausada' : 'Activa'}</td><td><button className="restaurant-row-action" onClick={() => abrir(e.id)}>Editar</button></td></tr>)}
      {!filtradas.length && <tr><td colSpan={7}>{cargando ? 'Cargando…' : 'No hay estaciones para mostrar.'}</td></tr>}
    </tbody></table></div>
    {estacionActiva && <div className="restaurant-modal-backdrop" onMouseDown={e => { if(e.target === e.currentTarget) cerrar(); }}><section role="dialog" aria-modal="true" aria-label="Estación de cocina" className="restaurant-modal">
      <header><strong>{respaldo?.some(e => e.id === estacionActiva) ? 'Editar estación' : 'Añadir estación'}</strong><button type="button" onClick={cerrar} aria-label="Cerrar">×</button></header>
      <form onSubmit={async e => { if (await guardar(e)) {setEstacionActiva(null); setRespaldo(null);} }}>
      {estaciones.filter(e => e.id === estacionActiva).map(estacion => <article key={estacion.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4  md:items-start">
        <label className="text-xs font-bold uppercase tracking-wide text-slate-500">Nombre de estación<input required maxLength={60} value={estacion.nombre} onChange={(event) => editar(estacion.id, { nombre: event.target.value })} placeholder="Ej.: Cocina caliente" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-medium normal-case text-slate-900"/></label>
        <fieldset><legend className="text-xs font-bold uppercase tracking-wide text-slate-500">Categorías asignadas</legend><div className="mt-1.5 flex flex-wrap gap-2">{categorias.map((categoria) => { const seleccionada = (estacion.categorias || []).includes(categoria); const yaAsignada = !seleccionada && estaciones.some((otra) => otra.id !== estacion.id && (otra.ubicacion_id || '') === (estacion.ubicacion_id || '') && (otra.categorias || []).includes(categoria)); return <label key={categoria} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${seleccionada ? 'border-orange-300 bg-orange-50 text-orange-900' : 'border-slate-200 text-slate-700'}`}><input type="checkbox" checked={seleccionada} disabled={yaAsignada} onChange={(event) => editar(estacion.id, { categorias: event.target.checked ? [...(estacion.categorias || []), categoria] : (estacion.categorias || []).filter((item) => item !== categoria) })} className="accent-orange-600"/>{categoria}</label>; })}{!categorias.length && <p className="text-sm text-slate-500">No hay categorías activas para asignar.</p>}</div></fieldset>
        <div className="grid gap-3 border-t border-slate-100 pt-3  md:grid-cols-3">
          <label className="text-xs font-bold text-slate-600">Ubicación<select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={estacion.ubicacion_id || ''} onChange={(e) => editar(estacion.id, { ubicacion_id: e.target.value })}><option value="">Todas las ubicaciones</option>{ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-600">Impresora de red<select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={estacion.impresora_id || ''} onChange={(e) => editar(estacion.id, { impresora_id: e.target.value })}><option value="">Impresora predeterminada del equipo</option>{impresoras.map((p) => <option key={String(p.id || ((p.name || '') + '-' + p.ip))} value={String(p.id || ((p.name || '') + '-' + p.ip))}>{p.name || p.ip}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-600">Descripción<input maxLength={500} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" value={estacion.descripcion || ''} onChange={(e) => editar(estacion.id, { descripcion: e.target.value })}/></label>
          <fieldset><legend className="text-xs font-bold text-slate-600">Personal de la estación</legend><div className="mt-1 flex flex-wrap gap-2">{usuarios.map((u) => <label key={u.auth_user_id} className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs"><input type="checkbox" checked={(estacion.usuarios || []).includes(u.auth_user_id)} onChange={(e) => editar(estacion.id, { usuarios: e.target.checked ? [...(estacion.usuarios || []), u.auth_user_id] : (estacion.usuarios || []).filter((id) => id !== u.auth_user_id) })}/>{u.nombre} {u.apellido}</label>)}</div></fieldset>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!estacion.impresion_pausada} onChange={(e) => editar(estacion.id, { impresion_pausada: e.target.checked })}/>Pausar impresión de esta estación</label>
        </div>
        <div className="flex flex-wrap items-center gap-2 ">
          <button type="button" disabled={!!probando || !estacion.nombre} onClick={() => probar(estacion)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold"><Printer size={15}/> {probando === estacion.id ? 'Enviando…' : 'Probar impresión'}</button>
          <select aria-label="Ubicación para copiar" value={destinosCopia[estacion.id] || ''} onChange={(e) => setDestinosCopia((a) => ({ ...a, [estacion.id]: e.target.value }))} className="rounded-lg border px-3 py-2 text-xs"><option value="">Copiar a ubicación…</option>{ubicaciones.filter((u) => u.id !== estacion.ubicacion_id).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select>
          <button type="button" disabled={!destinosCopia[estacion.id]} onClick={() => copiar(estacion)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-50"><Copy size={15}/> Copiar</button>
        </div>
      </article>)}
      <footer><button type="button" onClick={async e => { if (window.confirm('¿Eliminar esta estación?')) { if (await guardar(e, estaciones.filter(x => x.id !== estacionActiva))) {setEstacionActiva(null); setRespaldo(null);} } }} className="restaurant-delete">Eliminar</button><button type="button" onClick={cerrar}>Cerrar</button><button type="submit" disabled={guardando} className="restaurant-add">{guardando ? 'Guardando…' : 'Guardar'}</button></footer>
      </form>
    </section></div>}
  </section>;
}
