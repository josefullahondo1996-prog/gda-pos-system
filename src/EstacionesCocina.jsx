import { printKitchenTicket } from './utils/escposPrinter';
import { idImpresora } from './utils/restauranteImpresion';
import { useEffect, useState } from 'react';
import { Copy, Pause, Play, Printer, Trash2 } from 'lucide-react';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import { notificarConfiguracionEmpresaActualizada, useConfiguracionEmpresa } from './utils/useConfiguracionEmpresa';
import { useNotificacion } from './NotificacionContext';

export default function EstacionesCocina() {
  const { id: empresaId } = useEmpresaInfo();
  const { ajustes, cargando } = useConfiguracionEmpresa(empresaId);
  const { notificar } = useNotificacion();
  const [estaciones, setEstaciones] = useState([]);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [impresoras, setImpresoras] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [probando, setProbando] = useState(null);
  const [estacionActiva, setEstacionActiva] = useState(null);
  const [respaldo, setRespaldo] = useState(null);
  const [modalCopiar, setModalCopiar] = useState(false);
  const [estacionCopiarId, setEstacionCopiarId] = useState('');
  const [destinoCopia, setDestinoCopia] = useState('');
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
    event?.preventDefault?.();
    if (lista.some((estacion) => !String(estacion.nombre || '').trim())) return notificar.error('El nombre de cada estación es obligatorio.');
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

  const copiarEstacion = async () => {
    const origen = estaciones.find((estacion) => String(estacion.id) === String(estacionCopiarId));
    if (!origen || !destinoCopia || String(origen.ubicacion_id || '') === String(destinoCopia)) return notificar.error('Elegí una estación y otra ubicación de destino.');
    const ocupadas = new Set(estaciones.filter((estacion) => String(estacion.ubicacion_id || '') === String(destinoCopia)).flatMap((estacion) => estacion.categorias || []));
    if ((origen.categorias || []).some((categoria) => ocupadas.has(categoria))) return notificar.error('La ubicación de destino ya tiene categorías de esta estación asignadas.');
    const nueva = { ...origen, id: crypto.randomUUID(), ubicacion_id: destinoCopia, usuarios: [], impresora_id: '', impresion_pausada: false };
    if (await guardar(null, [...estaciones, nueva])) {
      setModalCopiar(false); setEstacionCopiarId(''); setDestinoCopia('');
      notificar.exito('Estación copiada a la ubicación seleccionada.');
    }
  };

  const cambiarPausa = (estacion) => guardar(null, estaciones.map((actual) => actual.id === estacion.id ? { ...actual, impresion_pausada: !actual.impresion_pausada } : actual));

  const eliminarEstacion = async (estacion) => {
    if (!window.confirm(`¿Eliminar la estación «${estacion.nombre}»?`)) return;
    await guardar(null, estaciones.filter((actual) => actual.id !== estacion.id));
  };

  const filtradas = estaciones.filter(e => (e.nombre + ' ' + (e.descripcion || '')).toLowerCase().includes(busqueda.toLowerCase()));
  const exportar = async (tipo) => {
    const XLSX = await import('xlsx');
    const filas = filtradas.map(e => ({ Estación: e.nombre, Ubicación: ubicaciones.find(u => String(u.id) === String(e.ubicacion_id))?.nombre || 'Todas', Impresora: impresoras.find(p => idImpresora(p) === String(e.impresora_id))?.name || '', Descripción: e.descripcion || '', Personal: (e.usuarios || []).map(id => { const u = usuarios.find(x => x.auth_user_id === id); return u ? u.nombre + ' ' + u.apellido : ''; }).join(', '), Impresión: e.impresion_pausada ? 'Pausada' : 'Activa' }));
    const hoja = XLSX.utils.json_to_sheet(filas);
    if (tipo === 'csv') { const blob = new Blob(['\ufeff' + XLSX.utils.sheet_to_csv(hoja)], {type:'text/csv;charset=utf-8'}); const url = URL.createObjectURL(blob); const enlace = document.createElement('a'); enlace.href = url; enlace.download = 'estaciones.csv'; enlace.click(); URL.revokeObjectURL(url); }
    else { const libro = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(libro, hoja, 'Estaciones'); XLSX.writeFile(libro, 'estaciones.xlsx'); }
  };
  return <section className="restaurant-data-panel restaurant-stations">
    <header className="restaurant-panel-header"><strong>Todas las estaciones de cocina</strong><div className="restaurant-station-header-actions"><button type="button" className="restaurant-copy-action" onClick={() => { setEstacionCopiarId(''); setDestinoCopia(''); setModalCopiar(true); }} disabled={!estaciones.length || ubicaciones.length < 2}><Copy size={15}/> Copiar a otra sucursal</button><button type="button" onClick={() => abrir()} className="restaurant-add">+ Añadir</button></div></header>
    <div className="restaurant-table-toolbar">
      <label>Mostrar <select value={limite} onChange={e => setLimite(Number(e.target.value))}>{[10,25,50,100].map(n => <option key={n}>{n}</option>)}</select> entradas</label>
      <div className="restaurant-export-actions"><button onClick={() => exportar('csv')}>Exportar a CSV</button><button onClick={() => exportar('excel')}>Exportar a Excel</button><button onClick={() => window.print()}>Imprimir / PDF</button></div>
      <input aria-label="Buscar estaciones" placeholder="Buscar ..." value={busqueda} onChange={e => setBusqueda(e.target.value)}/>
    </div>
    <div className="overflow-x-auto"><table className="restaurant-data-table"><thead><tr>{['Estación','Ubicación','Impresora','Descripción','Quién trabaja','Impresión','Acción'].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>
      {filtradas.slice(0,limite).map(e => <tr key={e.id}><td>{e.nombre}</td><td>{ubicaciones.find(u => String(u.id) === String(e.ubicacion_id))?.nombre || 'Todas'}</td><td>{impresoras.find(p => idImpresora(p) === String(e.impresora_id))?.name || 'Predeterminada'}</td><td>{e.descripcion || ''}</td><td>{(e.usuarios || []).length ? (e.usuarios || []).map(id => { const usuario = usuarios.find(item => item.auth_user_id === id); return usuario ? `${usuario.nombre} ${usuario.apellido || ''}`.trim() : ''; }).filter(Boolean).join(', ') : 'Sin asignar'}</td><td><span className={e.impresion_pausada ? 'restaurant-print-status is-paused' : 'restaurant-print-status'}>{e.impresion_pausada ? 'Pausada' : 'Imprime'}</span><div className="restaurant-station-row-controls"><button type="button" onClick={() => cambiarPausa(e)} title={e.impresion_pausada ? 'Reanudar impresión' : 'Pausar impresión'}>{e.impresion_pausada ? <Play size={14}/> : <Pause size={14}/>} {e.impresion_pausada ? 'Reanudar' : 'Pausar'}</button><button type="button" disabled={probando === e.id} onClick={() => probar(e)} title="Probar impresión"><Printer size={14}/> {probando === e.id ? 'Enviando…' : 'Probar'}</button></div></td><td><div className="restaurant-station-row-controls"><button className="restaurant-row-action" onClick={() => abrir(e.id)}>Editar</button><button className="restaurant-delete-row" type="button" onClick={() => eliminarEstacion(e)}><Trash2 size={14}/> Borrar</button></div></td></tr>)}
      {!filtradas.length && <tr><td colSpan={7}>{cargando ? 'Cargando…' : 'No hay estaciones para mostrar.'}</td></tr>}
    </tbody></table></div>
    {estacionActiva && <div className="restaurant-modal-backdrop" onMouseDown={e => { if(e.target === e.currentTarget) cerrar(); }}><section role="dialog" aria-modal="true" aria-labelledby="restaurant-station-modal-title" className="restaurant-modal restaurant-station-modal">
      <header><strong id="restaurant-station-modal-title">{respaldo?.some(e => e.id === estacionActiva) ? 'Editar Estación de Cocina' : 'Añadir Estación de Cocina'}</strong><button type="button" onClick={cerrar} aria-label="Cerrar">×</button></header>
      <form onSubmit={async e => { if (await guardar(e)) {setEstacionActiva(null); setRespaldo(null);} }}>
      {estaciones.filter(e => e.id === estacionActiva).map(estacion => <article key={estacion.id}>
        <label>Estación de Cocina *<input required maxLength={60} autoFocus value={estacion.nombre} onChange={(event) => editar(estacion.id, { nombre: event.target.value })} placeholder="Ej: Parrilla, Cocina caliente, Barra" /></label>
        <label>Ubicación de la empresa *<select required={Boolean(estacion.ubicacion_id) || !respaldo?.some(e => e.id === estacion.id)} value={estacion.ubicacion_id || ''} onChange={(event) => editar(estacion.id, { ubicacion_id: event.target.value })}><option value="">{respaldo?.some(e => e.id === estacion.id) ? 'Todas las ubicaciones (actual)' : 'Seleccione'}</option>{ubicaciones.map((ubicacion) => <option key={ubicacion.id} value={ubicacion.id}>{ubicacion.nombre}</option>)}</select></label>
        <label>Impresora<select value={estacion.impresora_id || ''} onChange={(event) => editar(estacion.id, { impresora_id: event.target.value })}><option value="">Seleccione</option>{impresoras.map((impresora) => <option key={String(impresora.id || ((impresora.name || '') + '-' + impresora.ip))} value={String(impresora.id || ((impresora.name || '') + '-' + impresora.ip))}>{impresora.name || impresora.ip}</option>)}</select><small>Opcional. Seleccione una impresora para imprimir comandas automáticamente.</small></label>
        <fieldset className="restaurant-station-users"><legend>¿Quién trabaja en esta estación?</legend><details><summary>{(estacion.usuarios || []).length ? `${(estacion.usuarios || []).length} usuario(s) seleccionado(s)` : 'Elegí uno o varios usuarios (o ninguno)'}</summary><div className="restaurant-station-user-options">{usuarios.map((usuario) => <label key={usuario.auth_user_id}><input type="checkbox" checked={(estacion.usuarios || []).includes(usuario.auth_user_id)} onChange={(event) => editar(estacion.id, { usuarios: event.target.checked ? [...new Set([...(estacion.usuarios || []), usuario.auth_user_id])] : (estacion.usuarios || []).filter((id) => id !== usuario.auth_user_id) })}/>{usuario.nombre} {usuario.apellido}</label>)}{!usuarios.length && <span>No hay usuarios activos disponibles.</span>}</div></details><small>Si ningún usuario está seleccionado, la estación no se asigna a una persona específica.</small></fieldset>
        <label>Descripción<textarea maxLength={500} rows={3} value={estacion.descripcion || ''} onChange={(event) => editar(estacion.id, { descripcion: event.target.value })} /></label>
      </article>)}
      <footer><button type="button" onClick={cerrar}>Cerrar</button><button type="submit" disabled={guardando} className="restaurant-add">{guardando ? 'Guardando…' : 'Guardar'}</button></footer>
      </form>
    </section></div>}
    {modalCopiar && <div className="restaurant-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalCopiar(false); }}><section role="dialog" aria-modal="true" aria-labelledby="restaurant-copy-station-title" className="restaurant-modal restaurant-copy-modal"><header><strong id="restaurant-copy-station-title">Copiar estación a otra sucursal</strong><button type="button" onClick={() => setModalCopiar(false)} aria-label="Cerrar">×</button></header><div className="restaurant-copy-form"><label>Estación<select value={estacionCopiarId} onChange={(event) => setEstacionCopiarId(event.target.value)}><option value="">Seleccione</option>{estaciones.map((estacion) => <option key={estacion.id} value={estacion.id}>{estacion.nombre}</option>)}</select></label><label>Ubicación de destino<select value={destinoCopia} onChange={(event) => setDestinoCopia(event.target.value)}><option value="">Seleccione</option>{ubicaciones.filter((ubicacion) => { const origen = estaciones.find((estacion) => String(estacion.id) === String(estacionCopiarId)); return !origen || String(ubicacion.id) !== String(origen.ubicacion_id || ''); }).map((ubicacion) => <option key={ubicacion.id} value={ubicacion.id}>{ubicacion.nombre}</option>)}</select></label><footer><button type="button" onClick={() => setModalCopiar(false)}>Cerrar</button><button type="button" className="restaurant-add" disabled={guardando || !estacionCopiarId || !destinoCopia} onClick={copiarEstacion}>{guardando ? 'Guardando…' : 'Copiar'}</button></footer></div></section></div>}
  </section>;
}
