import { tarifaDelivery, cumpleMinimoDelivery, listarZonasDelivery } from './utils/zonasDelivery';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import { useConfiguracionEmpresa } from './utils/useConfiguracionEmpresa';
import { useNotificacion } from './NotificacionContext';
import PizzaCustomizer from './PizzaCustomizer';
import MapaDelivery, { zonaEnCoordenadas } from './MapaDelivery';
import { productoEsGastronomico } from './utils/restauranteProducto';
import { QRCodeSVG } from 'qrcode.react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExternalLink, Copy, Download, Plus, Search, QrCode, Pencil, Pause, Play, Trash2, X, Save, Menu, ChevronLeft, ChevronRight, CheckCircle2, LoaderCircle, Minus, ShoppingCart, ClipboardList, Clock3, ChefHat, CircleX, RefreshCw, Truck } from 'lucide-react';

const nuevoFormulario = () => ({ nombre: '', estado: 'Activo', expira_el: '', descripcion: '', mensaje_bienvenida: '', categoria: [], marca: [], ubicacion_id: '', precio_min: '', precio_max: '', whatsapp: '', color: '#f59e0b', qr_color: '#111827', qr_titulo: '', qr_subtitulo: '' });
const urlPublica = (token) => `${window.location.origin}/catalogo-qr/${token}`;
const moneda = (n) => new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 }).format(Number(n || 0));
const etiquetaEstadoSeguimiento = (estado, esDelivery = false) => {
  if (estado === 'cancelado') return 'Pedido cancelado · consultá al negocio';
  if (esDelivery) return ({ recibido: 'Pedido recibido', preparando: 'Cocina está preparando tu pedido', listo: 'Pedido listo · esperando al repartidor', asignado: 'Repartidor asignado', en_camino: 'El repartidor está en camino', entregado: 'Pedido entregado' })[estado] || 'Pedido recibido';
  return ({ pendiente: 'Recibido · esperando confirmación', en_preparacion: 'En preparación', completado: 'Listo · avisá al personal' })[estado] || 'Pedido recibido';
};

export default function CatalogoQR({ initialSection = 'catalogos', modoRestaurante = false }) {
  const { id: empresaId } = useEmpresaInfo();
  const { ajustes } = useConfiguracionEmpresa(empresaId);
  const { notificar, confirmar } = useNotificacion();
  const [catalogos, setCatalogos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [limiteCatalogos, setLimiteCatalogos] = useState(25);
  const [columnasCatalogoCompactas, setColumnasCatalogoCompactas] = useState(false);
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(nuevoFormulario());
  const [guardando, setGuardando] = useState(false);
  const [qr, setQr] = useState(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [mesasCatalogo, setMesasCatalogo] = useState(null);
  const [mesas, setMesas] = useState([]);
  const [nuevaMesa, setNuevaMesa] = useState('');
  const mesasAutoAbiertas = useRef(false);

  useEffect(() => {
    let vigente = true;
    if (!empresaId) return () => { vigente = false; };
    (async () => {
      setCargando(true);
      const [c, p, u] = await Promise.all([
        supabase.from('catalogos_qr').select('*').eq('empresa_id', empresaId).eq('tipo_catalogo', modoRestaurante ? 'restaurante' : 'general').order('creado_en', { ascending: false }),
        supabase.from('productos').select('categoria,marca,datos_adicionales').eq('empresa_id', empresaId),
        supabase.from('ubicaciones_comerciales').select('id,nombre').eq('empresa_id', empresaId).eq('activo', true).order('nombre'),
      ]);
      if (!vigente) return;
      const faltaSeparacion = ['42703', 'PGRST204'].includes(c.error?.code) && /tipo_catalogo/i.test(c.error?.message || '');
      setErrorCarga(faltaSeparacion
        ? 'Falta aplicar la migración que separa Carta Online gastronómica y Catálogo QR general. Aplicá supabase/migrations/20261228000000_restaurante_catalogos_separados.sql en Supabase.'
        : c.error?.code === 'PGRST205' || c.error?.code === '42P01' ? 'Falta instalar la migración de Catálogo QR en Supabase. El módulo está listo, pero guardar y publicar seguirá desactivado hasta habilitar su tabla segura.' : (c.error ? `Error al cargar catálogos (${c.error.code || 'sin código'}): ${c.error.message || JSON.stringify(c.error)}` : ''));
      if (c.error && c.error.code !== 'PGRST205' && c.error.code !== '42P01') notificar.error(`No se pudieron cargar los catálogos: ${c.error.message}`);
      setCatalogos(c.data || []);
      const productosDeEsteCatalogo = (p.data || []).filter((producto) => productoEsGastronomico(producto) === modoRestaurante);
      setCategorias([...new Set(productosDeEsteCatalogo.map((x) => x.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
      setMarcas([...new Set(productosDeEsteCatalogo.map((x) => x.marca).filter(Boolean))].sort((a, b) => a.localeCompare(b))); setUbicaciones(u.data || []); setCargando(false);
    })();
    return () => { vigente = false; };
  }, [empresaId, modoRestaurante]);
  const visibles = useMemo(() => catalogos.filter((c) => c.nombre.toLowerCase().includes(busqueda.toLowerCase())), [catalogos, busqueda]);
  const exportarCatalogos = async (tipo) => {
    const XLSX = await import('xlsx');
    const hoja = XLSX.utils.json_to_sheet(visibles.map(c => ({ Catálogo:c.nombre, Estado:c.estado, Vistas:c.vistas || 0, Expira:c.expira_el || '', Enlace:urlPublica(c.public_token) })));
    if (tipo === 'csv') { const blob = new Blob([XLSX.utils.sheet_to_csv(hoja)], {type:'text/csv;charset=utf-8'}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download='catalogos.csv'; a.click(); URL.revokeObjectURL(url); }
    else { const libro = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(libro,hoja,'Catálogos'); XLSX.writeFile(libro,'catalogos.xlsx'); }
  };

  const abrirNuevo = () => { setEditando(null); setForm(nuevoFormulario()); setModal(true); };
  const abrirEdicion = (c) => {
    setEditando(c); setForm({ ...nuevoFormulario(), ...c, expira_el: c.expira_el || '', ubicacion_id: c.ubicacion_id || '', precio_min: c.precio_min ?? '', precio_max: c.precio_max ?? '', categoria: c.categoria || [], marca: c.marca || [] }); setModal(true);
  };
  const guardar = async (e) => {
    e.preventDefault(); if (!empresaId || !form.nombre.trim()) return;
    setGuardando(true);
    const payload = { ...form, tipo_catalogo: modoRestaurante ? 'restaurante' : 'general', nombre: form.nombre.trim(), empresa_id: empresaId, expira_el: form.expira_el || null, ubicacion_id: form.ubicacion_id || null, precio_min: form.precio_min === '' ? null : Number(form.precio_min), precio_max: form.precio_max === '' ? null : Number(form.precio_max) };
    const resp = editando
      ? await supabase.from('catalogos_qr').update(payload).eq('id', editando.id).eq('empresa_id', empresaId).select().single()
      : await supabase.from('catalogos_qr').insert(payload).select().single();
    setGuardando(false);
    if (resp.error) { notificar.error(`No se pudo guardar: ${resp.error.message}`); return; }
    setModal(false); setCatalogos((actual) => editando ? actual.map((x) => x.id === editando.id ? resp.data : x) : [resp.data, ...actual]);
    notificar.exito('Catálogo guardado correctamente.');
  };
  const alternar = async (c) => {
    const estado = c.estado === 'Activo' ? 'Pausado' : 'Activo';
    const { error } = await supabase.from('catalogos_qr').update({ estado }).eq('id', c.id).eq('empresa_id', empresaId);
    if (error) return notificar.error(`No se pudo actualizar: ${error.message}`);
    setCatalogos((xs) => xs.map((x) => x.id === c.id ? { ...x, estado } : x));
  };
  const eliminar = async (c) => {
    if (!(await confirmar(`¿Eliminar el catálogo “${c.nombre}”? Su enlace QR dejará de funcionar.`))) return;
    const { error } = await supabase.from('catalogos_qr').delete().eq('id', c.id).eq('empresa_id', empresaId);
    if (error) return notificar.error(`No se pudo eliminar: ${error.message}`);
    setCatalogos((xs) => xs.filter((x) => x.id !== c.id));
  };
  const copiar = async (c) => { await navigator.clipboard.writeText(urlPublica(c.public_token)); notificar.exito('Enlace copiado.'); };
  const descargarQR = (c) => {
    const svg = renderToStaticMarkup(<QRCodeSVG value={urlPublica(c.public_token)} size={720} level="H" includeMargin fgColor={c.qr_color || '#111827'} />);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `qr-${c.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`; a.click(); URL.revokeObjectURL(a.href);
  };
  const abrirMesas = async (catalogo) => {
    setMesasCatalogo(catalogo); setNuevaMesa('');
    const { data, error } = await supabase.from('catalogos_qr_mesas').select('*').eq('empresa_id', empresaId).eq('catalogo_id', catalogo.id).order('nombre');
    if (error) { notificar.error(`No se pudieron cargar las mesas. Aplicá database/migration_pedidos_qr_mesa.sql. ${error.message}`); setMesas([]); return; }
    setMesas(data || []);
  };
  useEffect(() => {
    if (initialSection !== 'mesas' || cargando || !catalogos.length || mesasAutoAbiertas.current) return;
    const catalogoConfigurado = catalogos.find((item) => String(item.id) === String(ajustes.restaurant_catalogo_qr_id));
    const catalogo = catalogoConfigurado?.estado === 'Activo'
      ? catalogoConfigurado
      : catalogos.find((item) => item.estado === 'Activo') || catalogos[0];
    mesasAutoAbiertas.current = true;
    if (!ajustes.enable_table_qr_orders) {
      notificar.error('Activá los pedidos QR por mesa en Restaurante → Configuración para administrar sus mesas.');
      return;
    }
    abrirMesas(catalogo);
  }, [initialSection, cargando, catalogos, ajustes.restaurant_catalogo_qr_id, ajustes.enable_table_qr_orders]);
  const crearMesa = async (event) => {
    event.preventDefault(); const nombre = nuevaMesa.trim();
    if (!nombre || !mesasCatalogo) return;
    const { data, error } = await supabase.from('catalogos_qr_mesas').insert({ empresa_id: empresaId, catalogo_id: mesasCatalogo.id, nombre }).select().single();
    if (error) return notificar.error(`No se pudo crear la mesa: ${error.message}`);
    setMesas((actual) => [...actual, data].sort((a,b) => a.nombre.localeCompare(b.nombre, 'es'))); setNuevaMesa('');
  };
  const alternarMesa = async (mesa) => {
    const { error } = await supabase.from('catalogos_qr_mesas').update({ activo: !mesa.activo }).eq('id', mesa.id).eq('empresa_id', empresaId);
    if (error) return notificar.error(`No se pudo actualizar la mesa: ${error.message}`);
    setMesas((actual) => actual.map((item) => item.id === mesa.id ? { ...item, activo: !mesa.activo } : item));
  };
  const descargarQRMesa = (mesa) => {
    const svg = renderToStaticMarkup(<QRCodeSVG value={urlPublica(mesa.public_token)} size={720} level="H" includeMargin fgColor={mesasCatalogo?.qr_color || '#111827'} />);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `qr-${mesa.nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`; a.click(); URL.revokeObjectURL(a.href);
  };

  return <div className={modoRestaurante ? "restaurant-admin restaurant-catalogos w-full p-3" : "min-h-full overflow-auto bg-slate-50 p-4 md:p-7"}>
    <div className={modoRestaurante ? "space-y-4" : "mx-auto max-w-7xl space-y-6"}>
      {modoRestaurante ? <header className="restaurant-page-heading"><h1>Mis Catálogos</h1><span>Cartas con productos configurados para el restaurante</span></header> :       <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 p-6 text-white shadow-lg">
        <div><div className="mb-2 flex items-center gap-2 text-amber-300"><QrCode size={19}/><span className="text-xs font-bold uppercase tracking-[.18em]">{initialSection === 'mesas' ? 'Configuración · Mesas' : 'Catálogo QR · Productos generales'}</span></div><h1 className="text-2xl font-bold">{initialSection === 'mesas' ? 'Mesas y códigos QR' : 'Tus catálogos públicos'}</h1><p className="mt-1 text-sm text-slate-300">{initialSection === 'mesas' ? 'Elegí un catálogo activo para crear mesas y administrar sus códigos QR.' : 'Compartí productos generales y precios con un enlace o código QR, sin mezclar la carta gastronómica.'}</p></div>
        <button onClick={abrirNuevo} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-3 font-bold text-slate-900 hover:bg-amber-300"><Plus size={18}/> Nuevo catálogo</button>
      </header>}

      <section className={modoRestaurante ? "restaurant-data-panel restaurant-catalog-panel" : "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6"}>
        {modoRestaurante && <div className="restaurant-panel-header"><strong>Mis catálogos</strong><button onClick={abrirNuevo} className="restaurant-add">+ Nuevo catálogo</button></div>}
        {modoRestaurante ? <div className="restaurant-table-toolbar"><label>Mostrar <select value={limiteCatalogos} onChange={e=>setLimiteCatalogos(Number(e.target.value))}>{[10,25,50,100].map(n=><option key={n}>{n}</option>)}</select> entradas</label><div className="restaurant-export-actions"><button type="button" onClick={()=>exportarCatalogos('csv')}>Exportar a CSV</button><button type="button" onClick={()=>exportarCatalogos('excel')}>Exportar a Excel</button><button type="button" onClick={()=>window.print()}>Imprimir</button><button type="button" onClick={()=>window.print()}>Exportar a PDF</button><button type="button" aria-pressed={columnasCatalogoCompactas} onClick={()=>setColumnasCatalogoCompactas(v=>!v)}>Visibilidad de columnas</button></div><input aria-label="Buscar catálogos" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar ..."/></div> : <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold text-slate-800">Mis catálogos <span className="ml-2 rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-500">{catalogos.length}</span></h2><p className="mt-1 text-xs text-slate-500">El catálogo público muestra precio y stock, y recibe pedidos desde un carrito. No cobra ni descuenta existencias.</p></div><label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2"><Search size={16} className="text-slate-400"/><input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar catálogo..." className="w-48 text-sm outline-none"/></label></div>}
        {errorCarga && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{errorCarga}<div className="mt-1 text-xs">Archivo de migración: database/migration_catalogo_qr.sql</div></div>}
        <div className="overflow-x-auto"><table className={modoRestaurante ? 'restaurant-data-table w-full min-w-[880px] text-left text-sm' + (columnasCatalogoCompactas ? ' restaurant-columns-compact' : '') : 'w-full min-w-[880px] text-left text-sm'}><thead><tr className="border-y border-slate-100 text-[11px] uppercase tracking-wide text-slate-500"><th className="px-3 py-3">Catálogo</th><th className="px-3 py-3">Enlace público</th><th className="px-3 py-3">Estado</th><th className="px-3 py-3">Vistas</th><th className="px-3 py-3">Expira</th><th className="px-3 py-3 text-right">Acciones</th></tr></thead><tbody className="divide-y divide-slate-100">{visibles.slice(0, modoRestaurante ? limiteCatalogos : visibles.length).map((c) => <tr key={c.id}><td className="px-3 py-4"><div className="font-semibold text-slate-800">{c.nombre}</div>{c.descripcion && <div className="max-w-56 truncate text-xs text-slate-500">{c.descripcion}</div>}</td><td className="px-3 py-4"><button onClick={() => copiar(c)} className="inline-flex max-w-60 items-center gap-1 truncate text-xs font-medium text-blue-700 hover:underline"><span className="truncate">{urlPublica(c.public_token)}</span><Copy size={13}/></button></td><td className="px-3 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c.estado === 'Activo' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{c.estado}</span></td><td className="px-3 py-4 font-medium text-slate-700">{c.vistas || 0}</td><td className="px-3 py-4 text-slate-600">{c.expira_el ? new Date(`${c.expira_el}T00:00:00`).toLocaleDateString('es-PY') : 'Sin vencimiento'}</td><td className="px-3 py-4"><div className="flex justify-end gap-1">{ajustes.enable_table_qr_orders && <button title="Administrar QR de mesas" onClick={() => abrirMesas(c)} className="rounded-lg p-2 text-orange-600 hover:bg-orange-50"><ClipboardList size={16}/></button>}<button title="Ver catálogo" onClick={() => window.open(urlPublica(c.public_token), '_blank', 'noopener,noreferrer')} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ExternalLink size={16}/></button><button title="Mostrar QR" onClick={() => setQr(c)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><QrCode size={16}/></button><button title="Descargar QR" onClick={() => descargarQR(c)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Download size={16}/></button><button title="Editar" onClick={() => abrirEdicion(c)} className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"><Pencil size={16}/></button><button title={c.estado === 'Activo' ? 'Pausar' : 'Activar'} onClick={() => alternar(c)} className="rounded-lg p-2 text-amber-600 hover:bg-amber-50">{c.estado === 'Activo' ? <Pause size={16}/> : <Play size={16}/>}</button><button title="Eliminar" onClick={() => eliminar(c)} className="rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 size={16}/></button></div></td></tr>)}{!cargando && visibles.length === 0 && <tr><td colSpan="6" className="py-12 text-center text-slate-400">No hay catálogos todavía. Creá uno para publicar tu primer catálogo QR.</td></tr>}</tbody></table>{modoRestaurante && <div className="restaurant-table-pagination">{visibles.length} entradas</div>}{cargando && <div className="py-10 text-center text-sm text-slate-400">Cargando catálogos...</div>}</div>
      </section>
    </div>
    {mesasCatalogo && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setMesasCatalogo(null); }}><section className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"><header className="flex items-center justify-between"><div><h2 className="text-lg font-black">QR de mesas</h2><p className="text-sm text-slate-500">Catálogo: {mesasCatalogo.nombre}</p></div><button onClick={() => setMesasCatalogo(null)} aria-label="Cerrar" className="rounded p-2 hover:bg-slate-100"><X size={18}/></button></header><form onSubmit={crearMesa} className="mt-4 flex gap-2"><input required maxLength="60" value={nuevaMesa} onChange={(e) => setNuevaMesa(e.target.value)} placeholder="Ej.: Mesa 1" className="min-w-0 flex-1 rounded-lg border px-3 py-2"/><button className="rounded-lg bg-orange-500 px-4 py-2 font-bold text-white">Agregar mesa</button></form><div className="mt-4 divide-y rounded-xl border">{mesas.map((mesa) => <div key={mesa.id} className="flex items-center gap-2 p-3"><div className="min-w-0 flex-1"><strong>{mesa.nombre}</strong><button onClick={() => navigator.clipboard.writeText(urlPublica(mesa.public_token))} className="block max-w-full truncate text-xs text-blue-700">{urlPublica(mesa.public_token)}</button></div><button title="Descargar QR" onClick={() => descargarQRMesa(mesa)} className="rounded p-2 hover:bg-slate-100"><Download size={16}/></button><button title={mesa.activo ? 'Desactivar mesa' : 'Activar mesa'} onClick={() => alternarMesa(mesa)} className="rounded p-2 hover:bg-slate-100">{mesa.activo ? <Pause size={16}/> : <Play size={16}/>}</button></div>)}{mesas.length === 0 && <p className="p-5 text-center text-sm text-slate-500">Todavía no hay mesas. Agregá la primera para generar su QR.</p>}</div><p className="mt-3 text-xs text-slate-500">El pedido se recibirá en Pedidos con el nombre de la mesa. No realiza cobro automático.</p></section></div>}

    {modal && <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm"><form onSubmit={guardar} className={modoRestaurante ? "restaurant-modal my-auto max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl" : "my-auto max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"}><div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4"><div><h2 className="font-bold text-slate-900">{editando ? 'Editar catálogo' : 'Nuevo catálogo'}</h2><p className="text-xs text-slate-500">Datos básicos, filtros y personalización del QR</p></div><button type="button" onClick={() => setModal(false)} className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button></div>
      <div className="grid gap-5 p-5 md:grid-cols-2"><div className="space-y-3 md:col-span-2"><h3 className="font-semibold text-slate-800">Datos básicos</h3><div className="grid gap-3 md:grid-cols-2"><label className="text-xs font-semibold text-slate-600">Nombre *<input required maxLength="100" value={form.nombre} onChange={(e) => setForm({...form,nombre:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm" placeholder="Ej.: Catálogo de repuestos"/></label><label className="text-xs font-semibold text-slate-600">Estado<select value={form.estado} onChange={(e) => setForm({...form,estado:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm"><option>Activo</option><option>Pausado</option></select></label><label className="text-xs font-semibold text-slate-600">Expira el<input type="date" value={form.expira_el} onChange={(e) => setForm({...form,expira_el:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm"/></label><label className="text-xs font-semibold text-slate-600">WhatsApp del vendedor<input value={form.whatsapp} onChange={(e) => setForm({...form,whatsapp:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm" placeholder="595981234567"/></label><label className="text-xs font-semibold text-slate-600 md:col-span-2">Descripción<textarea value={form.descripcion || ''} onChange={(e) => setForm({...form,descripcion:e.target.value})} rows="2" className="mt-1 w-full rounded-lg border p-2.5 text-sm"/></label><label className="text-xs font-semibold text-slate-600 md:col-span-2">Mensaje de bienvenida<textarea value={form.mensaje_bienvenida || ''} onChange={(e) => setForm({...form,mensaje_bienvenida:e.target.value})} rows="2" className="mt-1 w-full rounded-lg border p-2.5 text-sm" placeholder="Consultanos disponibilidad por WhatsApp"/></label></div></div>
      <div className="space-y-3"><h3 className="font-semibold text-slate-800">Qué productos mostrar</h3><label className="block text-xs font-semibold text-slate-600">Sucursal<select value={form.ubicacion_id} onChange={(e) => setForm({...form,ubicacion_id:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm"><option value="">Todas las sucursales</option>{ubicaciones.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}</select></label><div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold text-slate-600">Precio mínimo<input type="number" min="0" value={form.precio_min} onChange={(e) => setForm({...form,precio_min:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm"/></label><label className="text-xs font-semibold text-slate-600">Precio máximo<input type="number" min="0" value={form.precio_max} onChange={(e) => setForm({...form,precio_max:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm"/></label></div><label className="block text-xs font-semibold text-slate-600">Categorías <span className="font-normal">(vacío = todas)</span><select multiple value={form.categoria} onChange={(e) => setForm({...form,categoria:[...e.target.selectedOptions].map((x)=>x.value)})} className="mt-1 h-32 w-full rounded-lg border p-2 text-sm">{categorias.map((x)=><option key={x}>{x}</option>)}</select></label><label className="block text-xs font-semibold text-slate-600">Marcas <span className="font-normal">(vacío = todas)</span><select multiple value={form.marca} onChange={(e) => setForm({...form,marca:[...e.target.selectedOptions].map((x)=>x.value)})} className="mt-1 h-32 w-full rounded-lg border p-2 text-sm">{marcas.map((x)=><option key={x}>{x}</option>)}</select></label></div>
      <div className="space-y-3"><h3 className="font-semibold text-slate-800">Personalización y QR</h3><label className="block text-xs font-semibold text-slate-600">Color del catálogo<input type="color" value={form.color} onChange={(e)=>setForm({...form,color:e.target.value})} className="mt-1 h-10 w-full rounded-lg border p-1"/></label><label className="block text-xs font-semibold text-slate-600">Color del código QR<input type="color" value={form.qr_color} onChange={(e)=>setForm({...form,qr_color:e.target.value})} className="mt-1 h-10 w-full rounded-lg border p-1"/></label><label className="block text-xs font-semibold text-slate-600">Título del QR<input value={form.qr_titulo} onChange={(e)=>setForm({...form,qr_titulo:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm"/></label><label className="block text-xs font-semibold text-slate-600">Subtítulo del QR<input value={form.qr_subtitulo} onChange={(e)=>setForm({...form,qr_subtitulo:e.target.value})} className="mt-1 w-full rounded-lg border p-2.5 text-sm"/></label><p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Los clientes podrán agregar productos al carrito y enviar un pedido. El pedido no cobra ni descuenta stock; se confirma y registra como pendiente para que tu equipo lo prepare.</p></div></div>
      <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-white p-4"><button type="button" onClick={()=>setModal(false)} className="rounded-lg border px-4 py-2 text-sm font-semibold">Cancelar</button><button disabled={guardando} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"><Save size={16}/>{guardando?'Guardando...':'Guardar catálogo'}</button></div></form></div>}
    {qr && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4" onClick={()=>setQr(null)}><div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl" onClick={(e)=>e.stopPropagation()}><button onClick={()=>setQr(null)} className="float-right rounded p-1 hover:bg-slate-100"><X size={18}/></button><h3 className="mt-2 font-bold text-slate-900">{qr.qr_titulo || qr.nombre}</h3><p className="text-sm text-slate-500">{qr.qr_subtitulo || 'Escaneá para ver el catálogo'}</p><QRCodeSVG value={urlPublica(qr.public_token)} size={256} level="H" includeMargin fgColor={qr.qr_color || '#111827'} className="mx-auto my-4"/><div className="flex justify-center gap-2"><button onClick={()=>copiar(qr)} className="rounded-lg border px-3 py-2 text-sm font-semibold">Copiar enlace</button><button onClick={()=>descargarQR(qr)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"><Download size={15}/> Descargar SVG</button></div></div></div>}
  </div>;
}

export function CatalogoQRPublico() {
  const token = window.location.pathname.split('/').filter(Boolean).at(-1);
  const [catalogo, setCatalogo] = useState(null); const [cargando, setCargando] = useState(true); const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('Todas'); const [menuCategoriasAbierto, setMenuCategoriasAbierto] = useState(false);
  const [carrito, setCarrito] = useState({}); const [carritoAbierto, setCarritoAbierto] = useState(false); const [nombreCliente, setNombreCliente] = useState(''); const [telefonoCliente, setTelefonoCliente] = useState(''); const [notaPedido, setNotaPedido] = useState(''); const [errorPedido, setErrorPedido] = useState(''); const [guardandoPedido, setGuardandoPedido] = useState(false); const [pedidoConfirmado, setPedidoConfirmado] = useState(null);
  const [estadoSeguimiento, setEstadoSeguimiento] = useState(null);
  const [zonasDelivery, setZonasDelivery] = useState([]); const [modalidadPedido, setModalidadPedido] = useState('retiro'); const [direccionDelivery, setDireccionDelivery] = useState(''); const [zonaDeliveryId, setZonaDeliveryId] = useState('');
  const [ubicacionDelivery, setUbicacionDelivery] = useState(null); const [sinUbicacionDelivery, setSinUbicacionDelivery] = useState(false); const [buscandoUbicacion, setBuscandoUbicacion] = useState(false); const [errorUbicacion, setErrorUbicacion] = useState('');
  const [destinatarioOtro, setDestinatarioOtro] = useState(false); const [nombreDestinatario, setNombreDestinatario] = useState(''); const [telefonoDestinatario, setTelefonoDestinatario] = useState(''); const [pagoCon, setPagoCon] = useState('');
  const [configPagoDelivery, setConfigPagoDelivery] = useState({ acepta_efectivo: true, acepta_transferencia: false, acepta_tarjeta: false }); const [metodoPagoDelivery, setMetodoPagoDelivery] = useState('efectivo'); const [comprobanteTransferencia, setComprobanteTransferencia] = useState(null);
  const [pizzaParaConfigurar, setPizzaParaConfigurar] = useState(null);
  const [configuracionesPizza, setConfiguracionesPizza] = useState({});
  const sliderCategoriasRef = useRef(null); const productosRef = useRef(null);
  useEffect(() => { let vivo = true; (async () => { const { data: mesa } = await supabase.rpc('obtener_mesa_qr_publica', { p_token: token }); if (!vivo) return; if (mesa) { setCatalogo(mesa); setCargando(false); return; } const { data } = await supabase.rpc('obtener_catalogo_qr_publico', { p_token: token }); if (vivo) { setCatalogo(data); setCargando(false); } })(); return () => { vivo = false; }; }, [token]);
  useEffect(() => { let vivo = true; listarZonasDelivery(supabase, token).then(({ data }) => { if (vivo) setZonasDelivery(data || []); }); return () => { vivo = false; }; }, [token]);
  useEffect(() => { let vivo = true; supabase.rpc('obtener_pago_delivery_qr_publico', { p_token: token }).then(({ data }) => { if (!vivo || !data) return; setConfigPagoDelivery(data); const primeroDisponible = data.acepta_efectivo ? 'efectivo' : data.acepta_transferencia ? 'transferencia' : data.acepta_tarjeta ? 'tarjeta' : 'efectivo'; setMetodoPagoDelivery(primeroDisponible); }); return () => { vivo = false; }; }, [token]);
  useEffect(() => {
    const seguimientoToken = pedidoConfirmado?.id;
    if (!seguimientoToken) return undefined;
    let vivo = true;
    const consultar = async () => {
      const { data } = await supabase.rpc('obtener_estado_pedido_qr_publico', { p_pedido_id: seguimientoToken });
      if (vivo && data) setEstadoSeguimiento(data);
    };
    consultar();
    const intervalo = window.setInterval(consultar, 10000);
    return () => { vivo = false; window.clearInterval(intervalo); };
  }, [pedidoConfirmado?.id]);
  const productos = catalogo?.productos || [];
  const cantidadEnCarrito = Object.values(carrito).reduce((total, cantidad) => total + Number(cantidad || 0), 0);
  const itemsCarrito = Object.entries(carrito).map(([id, cantidad]) => ({ producto: productos.find((item) => String(item.id) === id), cantidad: Number(cantidad), seleccion: configuracionesPizza[id] })).filter((item) => item.producto && item.cantidad > 0);
  const precioCatalogo = (item) => Number(item.seleccion?.precio ?? item.producto.precio ?? 0);
  const zonaDetectada = zonaEnCoordenadas(ubicacionDelivery, zonasDelivery);
  const zonaManualSeleccionada = zonasDelivery.find((z) => z.id === zonaDeliveryId && !(Number(z.radio_km) > 0) && (z.poligono || []).length < 3);
  const zonaDeliveryActual = zonaDetectada || zonaManualSeleccionada;
  const subtotalCarrito = itemsCarrito.reduce((total, item) => total + precioCatalogo(item) * item.cantidad, 0);
  const costoDeliverySeleccionado = modalidadPedido === 'delivery' && !sinUbicacionDelivery ? tarifaDelivery(zonaDeliveryActual, subtotalCarrito) : 0;
  const totalCarrito = subtotalCarrito + costoDeliverySeleccionado;
  const categorias = [...new Set(productos.map((p) => p.categoria?.trim() || 'Sin categoría'))].sort((a, b) => a.localeCompare(b, 'es'));
  const productosFiltrados = productos.filter((p) => {
    const coincideBusqueda = `${p.nombre} ${p.codigo || ''} ${p.categoria || ''}`.toLowerCase().includes(busqueda.toLowerCase());
    const coincideCategoria = categoriaActiva === 'Todas' || (p.categoria?.trim() || 'Sin categoría') === categoriaActiva;
    return coincideBusqueda && coincideCategoria;
  });
  const whatsapp = catalogo?.whatsapp?.replace(/\D/g, '');
  const stockDisponible = (producto) => producto.pizza || producto.administra_stock === false || producto.stock_disponible == null ? null : Math.max(0, Number(producto.stock_disponible));
  const formatoCantidad = (cantidad) => new Intl.NumberFormat('es-PY', { maximumFractionDigits: 3 }).format(Number(cantidad || 0));
  const actualizarCarrito = (producto, delta) => {
    if (producto.pizza && !configuracionesPizza[String(producto.id)]) { setPizzaParaConfigurar(producto); return; }
    const stock = stockDisponible(producto);
    setCarrito((actual) => {
      const solicitado = Number(actual[producto.id] || 0) + delta;
      const cantidad = Math.max(0, Math.min(stock == null ? Number.POSITIVE_INFINITY : stock, solicitado));
      const siguiente = { ...actual };
      if (cantidad === 0) delete siguiente[producto.id]; else siguiente[producto.id] = cantidad;
      return siguiente;
    });
  };
  const agregarPizzaCatalogo = (seleccion) => {
    const producto = pizzaParaConfigurar;
    if (!producto) return;
    const key = String(producto.id);
    setConfiguracionesPizza((actual) => ({ ...actual, [key]: seleccion }));
    setCarrito((actual) => ({ ...actual, [key]: Number(actual[key] || 0) + 1 }));
    setPizzaParaConfigurar(null);
  };
  const abrirCarrito = () => { setPedidoConfirmado(null); setErrorPedido(''); setCarritoAbierto(true); };
  const cambiarUbicacionDelivery = (coordenadas) => {
    setUbicacionDelivery(coordenadas); setSinUbicacionDelivery(false); setErrorUbicacion('');
    const zona = zonaEnCoordenadas(coordenadas, zonasDelivery);
    // A single unbounded zone is a flat delivery fee for the whole service area.
    // With multiple zones, their polygons are required to determine the right fee
    // from the customer's GPS position without asking them to choose a zone.
    const tarifaUnica = zonasDelivery.length === 1 && !(Number(zonasDelivery[0].radio_km) > 0) && (zonasDelivery[0].poligono || []).length < 3
      ? zonasDelivery[0]
      : null;
    setZonaDeliveryId(zona?.id || tarifaUnica?.id || '');
    const coordenadasTexto = `Ubicación GPS: ${Number(coordenadas[0]).toFixed(6)}, ${Number(coordenadas[1]).toFixed(6)}`;
    setDireccionDelivery((actual) => !actual.trim() || actual.startsWith('Ubicación GPS:') ? coordenadasTexto : actual);
  };
  const usarUbicacionActual = () => {
    if (!navigator.geolocation) return setErrorUbicacion('Este dispositivo no permite obtener la ubicación. Marcá el punto directamente en el mapa.');
    setBuscandoUbicacion(true); setErrorUbicacion('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { cambiarUbicacionDelivery([coords.latitude, coords.longitude]); setBuscandoUbicacion(false); },
      (errorGeo) => { setBuscandoUbicacion(false); setErrorUbicacion(errorGeo.code === 1 ? 'No se autorizó la ubicación. Podés marcarla en el mapa.' : 'No se pudo obtener la ubicación. Marcala manualmente en el mapa.'); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  };
  const seleccionarDelivery = () => {
    setModalidadPedido('delivery');
    setSinUbicacionDelivery(false);
    setErrorUbicacion('');
    if (!ubicacionDelivery) usarUbicacionActual();
  };
  const enviarPedido = async (event) => {
    event.preventDefault(); setErrorPedido('');
    if ((!catalogo?.mesa && (!nombreCliente.trim() || telefonoCliente.replace(/\D/g, '').length < 8)) || itemsCarrito.length === 0) return setErrorPedido(catalogo?.mesa ? 'Agregá al menos un producto.' : 'Ingresá tu nombre, un teléfono válido y al menos un producto.');
    if (!catalogo?.mesa && modalidadPedido === 'delivery') {
      if (direccionDelivery.trim().length < 5) return setErrorPedido('Ingresá calle, número y una referencia para la entrega.');
      if (!ubicacionDelivery && !sinUbicacionDelivery) return setErrorPedido('Marcá tu ubicación en el mapa o indicá que el local te llame para confirmarla.');
      if (ubicacionDelivery && !zonaDetectada && !zonaManualSeleccionada && !sinUbicacionDelivery) return setErrorPedido('Tu ubicación está fuera de la cobertura configurada. Consultá con el local o corregí el punto del mapa.');
      if (destinatarioOtro && nombreDestinatario.trim().length < 2) return setErrorPedido('Ingresá el nombre de la persona que recibirá el pedido.');
      if (destinatarioOtro && telefonoDestinatario && telefonoDestinatario.replace(/\D/g,'').length < 8) return setErrorPedido('El teléfono del destinatario debe tener al menos 8 dígitos.');
      if (!sinUbicacionDelivery && !cumpleMinimoDelivery(zonaDeliveryActual, subtotalCarrito)) return setErrorPedido('El pedido mínimo para esta zona es '+moneda(zonaDeliveryActual.minimo_pedido)+'.');
      if (metodoPagoDelivery === 'efectivo' && pagoCon && Number(pagoCon) < totalCarrito) return setErrorPedido('El efectivo indicado no puede ser menor que el total a pagar.');
      if (metodoPagoDelivery === 'transferencia' && !comprobanteTransferencia) return setErrorPedido('Adjuntá una imagen del comprobante de transferencia.');
      if (comprobanteTransferencia && (!['image/jpeg','image/png','image/webp'].includes(comprobanteTransferencia.type) || comprobanteTransferencia.size > 5 * 1024 * 1024)) return setErrorPedido('El comprobante debe ser JPG, PNG o WEBP y pesar hasta 5 MB.');
    }
    setGuardandoPedido(true);
    let comprobantePath = null;
    if (!catalogo?.mesa && modalidadPedido === 'delivery' && metodoPagoDelivery === 'transferencia' && comprobanteTransferencia) {
      const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[comprobanteTransferencia.type];
      comprobantePath = `${token}/${crypto.randomUUID()}.${extension}`;
      const { error: errorSubida } = await supabase.storage.from('delivery-comprobantes').upload(comprobantePath, comprobanteTransferencia, { upsert: false, contentType: comprobanteTransferencia.type });
      if (errorSubida) { setGuardandoPedido(false); setErrorPedido(`No se pudo subir el comprobante: ${errorSubida.message}. Volvé a intentarlo.`); return; }
    }
    const { data, error } = catalogo?.mesa
      ? await supabase.rpc('crear_pedido_mesa_qr_publico', { p_token: token, p_items: itemsCarrito.map(({ producto, cantidad, seleccion }) => ({ producto_id: producto.id, cantidad, ...(seleccion ? { configuracion_pizza: seleccion.configuracion_pizza } : {}) })), p_nota: notaPedido.trim() || null })
      : modalidadPedido === 'delivery'
        ? await supabase.rpc('crear_pedido_delivery_qr_publico', { p_token: token, p_cliente_nombre: nombreCliente.trim(), p_cliente_telefono: telefonoCliente.trim(), p_items: itemsCarrito.map(({ producto, cantidad, seleccion }) => ({ producto_id: producto.id, cantidad, ...(seleccion ? { configuracion_pizza: seleccion.configuracion_pizza } : {}) })), p_nota: notaPedido.trim() || null, p_direccion: direccionDelivery.trim(), p_zona_id: sinUbicacionDelivery ? null : zonaDeliveryActual?.id || null, p_latitud: ubicacionDelivery?.[0] ?? null, p_longitud: ubicacionDelivery?.[1] ?? null, p_sin_ubicacion: sinUbicacionDelivery, p_destinatario: destinatarioOtro ? nombreDestinatario.trim() : null, p_destinatario_telefono: destinatarioOtro ? telefonoDestinatario.trim() || null : null, p_pago_con: metodoPagoDelivery === 'efectivo' && pagoCon ? Number(pagoCon) : null, p_metodo_pago: metodoPagoDelivery, p_comprobante_path: comprobantePath })
        : await supabase.rpc('crear_pedido_catalogo_qr_publico', { p_token: token, p_cliente_nombre: nombreCliente.trim(), p_cliente_telefono: telefonoCliente.trim(), p_items: itemsCarrito.map(({ producto, cantidad, seleccion }) => ({ producto_id: producto.id, cantidad, ...(seleccion ? { configuracion_pizza: seleccion.configuracion_pizza } : {}) })), p_nota: notaPedido.trim() || null });
    setGuardandoPedido(false);
    if (error) {
      const mensajeError = error.message || '';
      const rpcNoDisponible = error.code === 'PGRST202' || error.code === '42883' || mensajeError.includes('crear_pedido_catalogo_qr_publico');
      setErrorPedido(mensajeError.includes('COMPROBANTE_REQUERIDO')
        ? 'Adjuntá nuevamente el comprobante de transferencia.'
        : mensajeError.includes('METODO_PAGO_NO_DISPONIBLE')
          ? 'El negocio ya no acepta ese medio de pago. Actualizá el catálogo e intentá de nuevo.'
        : mensajeError.includes('STOCK_INSUFICIENTE')
          ? 'Cambió el stock de uno o más productos. Actualizamos las existencias; ajustá el carrito y volvé a enviar.'
        : mensajeError.includes('ZONA_FUERA_DE_COBERTURA')
          ? 'La ubicación está fuera del radio o las áreas de entrega habilitadas. Marcá otro punto o consultá al local.'
          : mensajeError.includes('UBICACION_REQUERIDA')
            ? 'Marcá el punto en el mapa o seleccioná “Que me llamen para confirmarla”.'
        : rpcNoDisponible
          ? 'Los pagos de delivery aún no están habilitados. Aplicá database/migration_delivery_pago_catalogo.sql en Supabase y volvé a intentar.'
          : `No se pudo enviar el pedido: ${mensajeError}`);
      if (mensajeError.includes('STOCK_INSUFICIENTE')) {
        const { data: catalogoActualizado } = await supabase.rpc('obtener_catalogo_qr_publico', { p_token: token });
        if (catalogoActualizado) setCatalogo(catalogoActualizado);
      }
      return;
    }
    setPedidoConfirmado(data); setEstadoSeguimiento(null); setCarrito({}); setConfiguracionesPizza({}); setComprobanteTransferencia(null);
  };
  const seleccionarCategoria = (categoria) => {
    setCategoriaActiva(categoria);
    setMenuCategoriasAbierto(false);
    requestAnimationFrame(() => productosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const moverSliderCategorias = (direccion) => sliderCategoriasRef.current?.scrollBy({ left: direccion * 240, behavior: 'smooth' });
  if (cargando) return <main className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">Cargando catálogo...</main>;
  if (!catalogo) return <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-center"><div><QrCode className="mx-auto mb-3 text-slate-300" size={44}/><h1 className="text-xl font-bold text-slate-800">Este catálogo no está disponible</h1><p className="mt-1 text-sm text-slate-500">El enlace pudo haber vencido o el catálogo fue pausado.</p></div></main>;
  return <main className="fixed inset-0 z-10 min-h-screen overflow-x-hidden overflow-y-auto overscroll-y-contain bg-slate-50 touch-pan-y" style={{'--catalog-color':catalogo.color || '#f59e0b', WebkitOverflowScrolling: 'touch'}}>
    <header className="relative z-30 bg-slate-950 px-5 py-7 text-white" style={{borderBottom:`5px solid ${catalogo.color || '#f59e0b'}`}}>
      <div className="mx-auto max-w-6xl">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-sm font-semibold text-amber-300">{catalogo.empresa}</p><h1 className="mt-2 text-3xl font-extrabold">{catalogo.nombre}</h1></div>
          <div className="relative shrink-0">
            <button type="button" aria-label="Abrir categorías" aria-expanded={menuCategoriasAbierto} onClick={() => setMenuCategoriasAbierto((abierto) => !abierto)} className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"><Menu size={19}/><span className="hidden sm:inline">Categorías</span></button>
            {menuCategoriasAbierto && <><button type="button" aria-label="Cerrar menú de categorías" onClick={() => setMenuCategoriasAbierto(false)} className="fixed inset-0 z-30 cursor-default"/><div className="absolute right-0 top-full z-40 mt-2 max-h-[70vh] w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 text-slate-800 shadow-xl"><p className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-slate-400">Categorías</p>{['Todas', ...categorias].map((categoria) => <button key={categoria} type="button" onClick={() => seleccionarCategoria(categoria)} className={`block w-full rounded-lg px-3 py-2.5 text-left text-sm transition ${categoriaActiva === categoria ? 'bg-slate-900 font-semibold text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{categoria}</button>)}</div></>}
          </div>
        </div>
        {catalogo.descripcion && <p className="mt-2 max-w-2xl text-slate-300">{catalogo.descripcion}</p>}{catalogo.bienvenida && <p className="mt-3 text-sm text-slate-200">{catalogo.bienvenida}</p>}
        <div className="mt-5 flex max-w-xl items-center gap-2 rounded-xl bg-white px-3 py-2 text-slate-500"><Search size={18}/><input value={busqueda} onChange={(e)=>setBusqueda(e.target.value)} placeholder="Buscar productos..." className="w-full text-sm outline-none"/></div>
      </div>
    </header>
    <nav aria-label="Deslizador de categorías" className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2">
        <button type="button" aria-label="Deslizar categorías a la izquierda" onClick={() => moverSliderCategorias(-1)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100"><ChevronLeft size={18}/></button>
        <div ref={sliderCategoriasRef} className="flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto scroll-smooth [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: 'none' }}>
          {['Todas', ...categorias].map((categoria) => <button key={categoria} type="button" onClick={() => seleccionarCategoria(categoria)} className={`shrink-0 snap-start rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${categoriaActiva === categoria ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}>{categoria}</button>)}
        </div>
        <button type="button" aria-label="Deslizar categorías a la derecha" onClick={() => moverSliderCategorias(1)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100"><ChevronRight size={18}/></button>
      </div>
    </nav>
    <section ref={productosRef} className="mx-auto max-w-6xl scroll-mt-16 px-4 py-7">
      <p className="mb-4 text-sm text-slate-500">{productosFiltrados.length} productos{categoriaActiva !== 'Todas' ? ` · ${categoriaActiva}` : ''}</p>
      <div key={categoriaActiva} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {productosFiltrados.map((p) => {
          const stock = stockDisponible(p);
          const stockCargado = stock !== null;
          const enCarrito = Number(carrito[p.id] || 0);
          return <article key={p.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="grid h-48 place-items-center bg-slate-100">{p.imagen ? <img src={p.imagen} alt={p.nombre} className="h-full w-full object-contain"/> : <QrCode className="text-slate-300" size={44}/>}</div>
            <div className="p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{p.categoria || p.marca || 'Producto'}</div>
              <h2 className="mt-1 line-clamp-2 min-h-12 font-bold text-slate-800">{p.nombre}</h2>
              {p.codigo && <p className="text-xs text-slate-400">Código: {p.codigo}</p>}
              {p.descripcion && <p className="mt-2 line-clamp-2 text-xs text-slate-500">{p.descripcion}</p>}
              <div className="mt-3 flex items-end justify-between gap-2"><span className="text-lg font-extrabold text-slate-900">{p.pizza ? `Desde ${moneda(Math.min(...(p.pizza.presentaciones || []).map((x) => Number(x.precio_promocional ?? x.precio_venta) || 0)))}` : moneda(p.precio)}</span><span className={`text-xs font-bold ${p.pizza ? (p.disponible ? 'text-emerald-700' : 'text-rose-600') : p.administra_stock === false || (stockCargado && stock > 0) ? 'text-emerald-700' : stockCargado ? 'text-rose-600' : 'text-amber-700'}`}>{p.pizza ? p.disponible ? 'Disponible' : 'Agotado' : p.administra_stock === false ? 'Sin control de stock' : stockCargado ? stock > 0 ? `${formatoCantidad(stock)} disponibles` : 'Agotado' : 'Stock por actualizar'}</span></div>
              {enCarrito > 0 ? <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 p-2"><span className="text-xs font-semibold text-slate-600">{p.pizza ? (configuracionesPizza[String(p.id)]?.nombre || 'Pizza personalizada') : `En el carrito: ${formatoCantidad(enCarrito)}`}</span><div className="flex items-center gap-2"><button type="button" aria-label={`Quitar una unidad de ${p.nombre}`} onClick={() => actualizarCarrito(p, -1)} className="grid h-9 w-9 place-items-center rounded-lg border hover:bg-slate-50"><Minus size={16}/></button><button type="button" aria-label={`Agregar una unidad de ${p.nombre}`} disabled={!p.pizza && p.administra_stock !== false && (!stockCargado || enCarrito >= stock)} onClick={() => p.pizza ? setPizzaParaConfigurar(p) : actualizarCarrito(p, 1)} className="grid h-9 w-9 place-items-center rounded-lg bg-slate-900 text-white hover:bg-slate-700 disabled:opacity-40"><Plus size={16}/></button></div></div> : <button type="button" disabled={p.pizza ? !p.disponible : p.administra_stock !== false && (!stockCargado || stock <= 0)} onClick={() => p.pizza ? setPizzaParaConfigurar(p) : actualizarCarrito(p, 1)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300" style={{ backgroundColor: (p.pizza ? p.disponible : p.administra_stock === false || (stockCargado && stock > 0)) ? (catalogo.color || '#f59e0b') : undefined }}><ShoppingCart size={16}/>{p.pizza ? (p.disponible ? 'Personalizar y pedir' : 'Agotado') : p.administra_stock === false ? 'Agregar al carrito' : !stockCargado ? 'Stock no disponible' : stock > 0 ? 'Agregar al carrito' : 'Sin stock'}</button>}
              {whatsapp && <a target="_blank" rel="noreferrer" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, consulto por ${p.nombre}${p.codigo ? ` (${p.codigo})` : ''}.`)}`} className="mt-2 block rounded-lg border border-emerald-200 px-3 py-2 text-center text-xs font-bold text-emerald-700 hover:bg-emerald-50">Consultar por WhatsApp</a>}
            </div>
          </article>;
        })}
      </div>
      {productosFiltrados.length===0 && <div className="rounded-xl border border-dashed p-12 text-center text-slate-400">No hay productos en esta categoría o que coincidan con la búsqueda.</div>}
    </section>
    {catalogo.mesa && <div className="mx-auto mb-3 max-w-4xl rounded-xl bg-orange-50 px-4 py-3 text-center font-bold text-orange-800">Pedido para {catalogo.mesa.nombre}</div>}
    <footer className="pb-24 text-center text-xs text-slate-400">Catálogo digital · {catalogo.empresa}</footer>
    {cantidadEnCarrito > 0 && <button type="button" onClick={abrirCarrito} className="fixed bottom-4 left-4 right-4 z-40 mx-auto flex max-w-xl items-center justify-between rounded-2xl bg-slate-950 px-5 py-4 text-left text-white shadow-xl"><span className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10"><ShoppingCart size={19}/></span><span><strong className="block text-sm">Ver carrito · {formatoCantidad(cantidadEnCarrito)} unidades</strong><span className="text-xs text-slate-300">Revisar y enviar pedido</span></span></span><strong>{moneda(totalCarrito)}</strong></button>}
    {carritoAbierto && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !guardandoPedido) setCarritoAbierto(false); }}><form onSubmit={enviarPedido} className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4"><div><p className="text-xs font-bold uppercase tracking-widest text-orange-600">Compra</p><h2 className="mt-1 text-xl font-black text-slate-900">{pedidoConfirmado ? 'Pedido recibido' : 'Tu carrito'}</h2></div><button type="button" onClick={() => setCarritoAbierto(false)} aria-label="Cerrar carrito" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={20}/></button></header>
      {pedidoConfirmado ? <div className="overflow-y-auto p-6 text-center"><CheckCircle2 className="mx-auto text-emerald-600" size={48}/><h3 className="mt-3 text-lg font-black text-slate-900">Pedido {pedidoConfirmado.numero_pedido} enviado</h3><p className="mt-2 text-sm text-slate-600">Total {modalidadPedido === 'delivery' ? sinUbicacionDelivery ? 'sin envío (a confirmar)' : 'con envío' : 'de esta comanda'}: <strong>{moneda(pedidoConfirmado.total)}</strong></p><p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{catalogo.mesa ? `Tu comanda se agregó a la cuenta de ${catalogo.mesa.nombre}. El personal confirmará cuándo está lista y el pago se realiza en el negocio.` : modalidadPedido === 'delivery' ? `Delivery solicitado para ${direccionDelivery}.${destinatarioOtro?` Recibe ${nombreDestinatario}.`:''} ${sinUbicacionDelivery?'El local te llamará para confirmar el punto y el costo del envío.':'El local recibió el punto del mapa y la tarifa de la zona.'} ${metodoPagoDelivery==='efectivo'?'Pagás en efectivo al recibir.':metodoPagoDelivery==='tarjeta'?'Pagás con tarjeta al recibir.':'El negocio recibió tu comprobante y confirmará la transferencia.'}` : 'El negocio revisará el pedido y confirmará disponibilidad y forma de pago.'} Este envío no es un cobro y todavía no descuenta stock.</p>{pedidoConfirmado.id ? <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-left"><p className="text-xs font-bold uppercase tracking-wide text-blue-700">Estado actual</p><p className="mt-1 font-black text-blue-950">{etiquetaEstadoSeguimiento(modalidadPedido === 'delivery' ? estadoSeguimiento?.delivery_estado : estadoSeguimiento?.estado, modalidadPedido === 'delivery')}</p><p className="mt-1 text-xs text-blue-800">Se actualiza automáticamente cada 10 segundos.</p>{estadoSeguimiento?.ultima_correccion_en&&<p role="status" className="mt-2 rounded-lg bg-amber-100 p-2 text-sm font-bold text-amber-950">El negocio corrigió tu comanda. Total actualizado: {moneda(estadoSeguimiento.total)}.</p>}<a href={`${window.location.origin}/pedido/seguimiento/${pedidoConfirmado.id}`} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-3 text-sm font-bold text-white">Ver seguimiento del pedido</a></div> : <p className="mt-4 rounded-lg bg-slate-100 p-3 text-xs text-slate-600">Para activar el seguimiento, ejecutá la migración <b>database/migration_restaurante_estado_pedido_cliente.sql</b> en Supabase.</p>}<button type="button" onClick={() => setCarritoAbierto(false)} className="mt-5 w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white">Volver al catálogo</button></div> : <>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {errorPedido && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{errorPedido}</div>}
          {itemsCarrito.length > 0 ? <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">{itemsCarrito.map(({ producto, cantidad, seleccion }) => <div key={producto.id} className="flex items-center gap-3 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800">{seleccion?.nombre || producto.nombre}</p><p className="text-xs text-slate-500">{moneda(precioCatalogo({ producto, seleccion }))} · stock {producto.pizza ? 'según receta' : formatoCantidad(stockDisponible(producto))}</p></div><div className="flex items-center gap-2"><button type="button" aria-label={`Quitar una unidad de ${producto.nombre}`} onClick={() => actualizarCarrito(producto, -1)} className="grid h-8 w-8 place-items-center rounded border"><Minus size={14}/></button><span className="min-w-7 text-center text-sm font-bold">{formatoCantidad(cantidad)}</span><button type="button" aria-label={`Agregar una unidad de ${producto.nombre}`} disabled={!producto.pizza && cantidad >= stockDisponible(producto)} onClick={() => actualizarCarrito(producto, 1)} className="grid h-8 w-8 place-items-center rounded bg-slate-900 text-white disabled:opacity-40"><Plus size={14}/></button><button type="button" aria-label={`Quitar ${producto.nombre} del carrito`} onClick={() => { setCarrito((actual) => { const siguiente = { ...actual }; delete siguiente[producto.id]; return siguiente; }); setConfiguracionesPizza((actual) => { const siguiente = { ...actual }; delete siguiente[producto.id]; return siguiente; }); }} className="grid h-8 w-8 place-items-center rounded text-rose-600 hover:bg-rose-50"><Trash2 size={15}/></button></div></div>)}</div> : <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">Tu carrito está vacío. Volvé al catálogo para elegir productos.</div>}
          <div className="space-y-1 border-t border-slate-200 pt-3 text-sm"><div className="flex justify-between"><span className="font-bold text-slate-600">Subtotal</span><span>{moneda(totalCarrito-costoDeliverySeleccionado)}</span></div>{modalidadPedido==='delivery'&&<div className="flex justify-between text-slate-600"><span>Envío · {sinUbicacionDelivery?'a confirmar':zonaDeliveryActual?.nombre||'seleccioná una zona'}</span><span>{sinUbicacionDelivery?'A confirmar':moneda(costoDeliverySeleccionado)}</span></div>}<div className="flex justify-between pt-1"><span className="font-black text-slate-800">Total estimado</span><strong className="text-lg">{moneda(totalCarrito)}</strong></div></div>
          {catalogo.mesa ? <div className="rounded-lg bg-orange-50 p-3 text-sm font-bold text-orange-800">Mesa: {catalogo.mesa.nombre}</div> : <>
            <div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>setModalidadPedido('retiro')} className={`rounded-lg border px-3 py-2.5 text-sm font-bold ${modalidadPedido==='retiro'?'border-orange-500 bg-orange-50 text-orange-800':'border-slate-200 text-slate-600'}`}>Retiro en local</button><button type="button" disabled={!zonasDelivery.length} onClick={seleccionarDelivery} className={`rounded-lg border px-3 py-2.5 text-sm font-bold disabled:opacity-40 ${modalidadPedido==='delivery'?'border-orange-500 bg-orange-50 text-orange-800':'border-slate-200 text-slate-600'}`}>Delivery</button></div>
            {!zonasDelivery.length&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">El local todavía no configuró zonas de delivery. Podés continuar con retiro o consultar al comercio.</p>}
            <fieldset className="space-y-2"><legend className="mb-1 text-sm font-bold text-slate-700">¿Para quién es?</legend><div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>{setDestinatarioOtro(false);setNombreDestinatario('');setTelefonoDestinatario('');}} className={`rounded-lg border px-3 py-2 text-sm font-bold ${!destinatarioOtro?'border-orange-500 bg-orange-50 text-orange-800':'border-slate-200 text-slate-600'}`}>Para mí</button><button type="button" onClick={()=>setDestinatarioOtro(true)} className={`rounded-lg border px-3 py-2 text-sm font-bold ${destinatarioOtro?'border-orange-500 bg-orange-50 text-orange-800':'border-slate-200 text-slate-600'}`}>🎁 Para otra persona</button></div></fieldset>
            <label className="block text-sm font-semibold text-slate-700">Tus datos · nombre<input required maxLength="120" value={nombreCliente} onChange={(event) => setNombreCliente(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" autoComplete="name"/></label>
            <label className="block text-sm font-semibold text-slate-700">Teléfono de contacto<input required minLength="8" maxLength="30" value={telefonoCliente} onChange={(event) => setTelefonoCliente(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" type="tel" autoComplete="tel"/></label>
            {destinatarioOtro&&<div className="grid gap-3 rounded-xl border border-orange-100 bg-orange-50/60 p-3 sm:grid-cols-2"><label className="block text-sm font-semibold text-slate-700">Nombre de quien recibe<input required maxLength="120" value={nombreDestinatario} onChange={(event)=>setNombreDestinatario(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" placeholder="Nombre del destinatario"/></label><label className="block text-sm font-semibold text-slate-700">Teléfono del destinatario (opcional)<input type="tel" maxLength="30" value={telefonoDestinatario} onChange={(event)=>setTelefonoDestinatario(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" placeholder="Número de contacto"/></label><p className="text-xs text-slate-600 sm:col-span-2">Ingresá la dirección de entrega en los campos siguientes.</p></div>}
            {modalidadPedido==='delivery'&&<div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="block text-sm font-semibold text-slate-700">Dirección de entrega <span className="text-[10px] font-black uppercase text-rose-600">Obligatorio</span><textarea required minLength="5" maxLength="300" value={direccionDelivery} onChange={(event)=>setDireccionDelivery(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" placeholder="Calle, número, barrio y referencia" autoComplete="street-address" rows="2"/></label>
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-slate-800">📍 Ubicación para la entrega <span className="text-[10px] font-black uppercase text-rose-600">Obligatorio</span></p><button type="button" onClick={usarUbicacionActual} disabled={buscandoUbicacion} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{buscandoUbicacion?'Buscando ubicación…':'Actualizar ubicación GPS'}</button></div>
              {errorUbicacion&&<p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{errorUbicacion}</p>}
              <MapaDelivery modo="pin" zonas={zonasDelivery} punto={ubicacionDelivery} radioKm={zonaDeliveryActual?.radio_km || Math.max(0, ...zonasDelivery.map((z) => Number(z.radio_km) || 0))} selectedZoneId={zonaDeliveryActual?.id} onPuntoChange={cambiarUbicacionDelivery}/>
              {ubicacionDelivery&&zonaDetectada&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">Cobertura: {zonaDetectada.nombre}{zonaDetectada.distancia_km!=null?` · ${zonaDetectada.distancia_km.toFixed(2)} km desde el negocio`:Number(zonaDetectada.radio_km)>0?` · hasta ${Number(zonaDetectada.radio_km)} km`:''} · envío {moneda(zonaDetectada.costo)}</p>}
              {ubicacionDelivery&&!zonaDetectada&&zonasDelivery.some((z)=>Number(z.radio_km)>0||(z.poligono||[]).length>=3)&&<p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Tu ubicación está fuera de la cobertura configurada. Consultá con el local o corregí el punto del mapa.</p>}
              {zonaDeliveryActual&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm font-bold text-emerald-800">Envío: {zonaDeliveryActual.nombre} · {moneda(costoDeliverySeleccionado)}{(zonaDeliveryActual.poligono||[]).length<3?' · tarifa única':''}</p>}
              {!zonaDetectada&&zonasDelivery.length>1&&zonasDelivery.every((z)=>!(Number(z.radio_km)>0)&&!(z.poligono||[]).length)&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">El local debe configurar un radio en kilómetros para calcular automáticamente la cobertura y el precio desde el mapa.</p>}
              {(!zonaDetectada&&zonasDelivery.some((z)=>!(Number(z.radio_km)>0)&&!(z.poligono||[]).length))&&<label className="block text-sm font-semibold text-slate-700">Zona de una configuración anterior<select required={!sinUbicacionDelivery} value={zonaDeliveryId} onChange={(event)=>setZonaDeliveryId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal"><option value="">Elegí una tarifa antigua</option>{zonasDelivery.filter((z)=>!(Number(z.radio_km)>0)&&!(z.poligono||[]).length).map((z)=><option key={z.id} value={z.id}>{z.nombre} · {moneda(z.costo)}</option>)}</select></label>}
              <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={sinUbicacionDelivery} onChange={(event)=>{const marcado=event.target.checked;setSinUbicacionDelivery(marcado);setUbicacionDelivery(null);setZonaDeliveryId('');setErrorUbicacion('');}} className="mt-0.5 accent-orange-500"/><span>No puedo marcarla, que me llamen <small className="mt-0.5 block font-normal text-slate-500">El pedido se registra y el local confirma ubicación y costo del envío.</small></span></label>
              <fieldset className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"><legend className="px-1 text-xs font-black uppercase tracking-wide text-slate-700">¿Cómo vas a pagar?</legend><div className="grid gap-2 sm:grid-cols-3">{[['efectivo','Efectivo',configPagoDelivery.acepta_efectivo],['transferencia','Transferencia',configPagoDelivery.acepta_transferencia],['tarjeta','Tarjeta al recibir',configPagoDelivery.acepta_tarjeta]].filter(([, , habilitado])=>habilitado).map(([valor,etiqueta])=><label key={valor} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm font-semibold ${metodoPagoDelivery===valor?'border-orange-400 bg-orange-50 text-orange-800':'border-slate-200 text-slate-700'}`}><input type="radio" name="delivery-metodo-pago" value={valor} checked={metodoPagoDelivery===valor} onChange={()=>setMetodoPagoDelivery(valor)} className="accent-orange-500"/>{etiqueta}</label>)}</div>{!configPagoDelivery.acepta_efectivo&&!configPagoDelivery.acepta_transferencia&&!configPagoDelivery.acepta_tarjeta&&<p className="text-sm text-rose-700">El negocio todavía no habilitó medios de pago para delivery.</p>}
                {metodoPagoDelivery==='efectivo'&&<label className="block text-sm font-semibold text-slate-700">¿Con cuánto pagás? (opcional)<input type="number" min={totalCarrito} step="1" value={pagoCon} onChange={(event)=>setPagoCon(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder={`Ej.: ${Math.ceil(totalCarrito/1000)*1000}`}/></label>}
                {metodoPagoDelivery==='tarjeta'&&<p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">El repartidor cobrará con tarjeta al entregar el pedido. El pago no se procesa desde este catálogo.</p>}
                {metodoPagoDelivery==='transferencia'&&<div className="space-y-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950"><p className="font-bold">Transferí al alias del negocio</p><p>Alias: <strong className="select-all">{configPagoDelivery.transferencia_alias}</strong>{configPagoDelivery.transferencia_alias&&<button type="button" onClick={()=>navigator.clipboard?.writeText(configPagoDelivery.transferencia_alias)} className="ml-2 rounded border border-emerald-300 px-2 py-1 text-xs font-bold">Copiar</button>}</p>{configPagoDelivery.transferencia_titular&&<p>Titular: {configPagoDelivery.transferencia_titular}</p>}{configPagoDelivery.transferencia_banco&&<p>Banco: {configPagoDelivery.transferencia_banco}</p>}<label className="block font-semibold">Adjuntá el comprobante <span className="text-rose-600">*</span><input required type="file" accept="image/jpeg,image/png,image/webp" onChange={(event)=>setComprobanteTransferencia(event.target.files?.[0]||null)} className="mt-1.5 block w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs"/><small className="mt-1 block font-normal">JPG, PNG o WEBP · máximo 5 MB</small></label>{comprobanteTransferencia&&<p className="text-xs">Archivo seleccionado: {comprobanteTransferencia.name}</p>}</div>}
              </fieldset>
            </div>}
          </>}
          <label className="block text-sm font-semibold text-slate-700">Nota para el negocio (opcional)<textarea maxLength="500" value={notaPedido} onChange={(event) => setNotaPedido(event.target.value)} rows="2" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Horario o detalle de entrega"/></label>
          <p className="text-xs text-slate-500">El stock se vuelve a validar al enviar. El pedido queda pendiente; el negocio confirmará disponibilidad y pago.</p>
        </div>
        <footer className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4"><button type="button" disabled={guardandoPedido} onClick={() => setCarritoAbierto(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600">Seguir mirando</button><button type="submit" disabled={guardandoPedido || itemsCarrito.length === 0 || (modalidadPedido==='delivery'&&!configPagoDelivery.acepta_efectivo&&!configPagoDelivery.acepta_transferencia&&!configPagoDelivery.acepta_tarjeta)} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60">{guardandoPedido ? <><LoaderCircle size={16} className="animate-spin"/>Enviando…</> : <><ShoppingCart size={16}/>Enviar pedido</>}</button></footer>
      </>}</form></div>}
    {pizzaParaConfigurar?.pizza && <PizzaCustomizer pizza={{ ...pizzaParaConfigurar.pizza, nombre: pizzaParaConfigurar.nombre }} onClose={() => setPizzaParaConfigurar(null)} onConfirm={agregarPizzaCatalogo} />}
  </main>;
}

export function EstadoPedidoQRPublico() {
  const token = window.location.pathname.split('/').filter(Boolean).at(-1);
  const [pedido, setPedido] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState('');
  const [actualizadoEn, setActualizadoEn] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let vivo = true;
    const consultar = async () => {
      const { data, error: errorConsulta } = await supabase.rpc('obtener_estado_pedido_qr_publico', { p_pedido_id: token });
      if (!vivo) return;
      setPedido(data || null);
      setError(errorConsulta ? 'No se pudo consultar el estado. Volvé a intentar en unos segundos.' : data ? '' : 'No encontramos este pedido. Revisá que el enlace esté completo.');
      setActualizadoEn(data ? new Date() : null);
      setCargando(false);
      setActualizando(false);
    };
    consultar();
    const intervalo = window.setInterval(consultar, 10000);
    return () => { vivo = false; window.clearInterval(intervalo); };
  }, [token, refreshKey]);

  const esDelivery = pedido?.delivery_tipo === 'delivery';
  const estadoActual = esDelivery ? pedido?.delivery_estado : pedido?.estado;
  const estadosMesa = [
    { id: 'pendiente', titulo: 'Pedido recibido', detalle: 'El negocio recibió tu comanda.', icono: ClipboardList },
    { id: 'en_preparacion', titulo: 'En preparación', detalle: 'Cocina está preparando tu pedido.', icono: ChefHat },
    { id: 'completado', titulo: 'Listo', detalle: 'Tu pedido está listo. Avisá al personal; el pago se realiza en el local.', icono: CheckCircle2 },
  ];
  const estadosDelivery = [
    { id: 'recibido', titulo: 'Pedido recibido', detalle: 'El negocio recibió tu pedido.', icono: ClipboardList },
    { id: 'preparando', titulo: 'En preparación', detalle: 'Cocina está preparando tu pedido.', icono: ChefHat },
    { id: 'listo', titulo: 'Listo para enviar', detalle: 'El pedido está listo para que salga el repartidor.', icono: CheckCircle2 },
    { id: 'en_camino', titulo: 'En camino', detalle: 'El repartidor salió hacia tu ubicación.', icono: Truck },
    { id: 'entregado', titulo: 'Entregado', detalle: 'El pedido fue entregado.', icono: CheckCircle2 },
  ];
  const estados = esDelivery ? estadosDelivery : estadosMesa;
  const estadoParaEtapas = esDelivery && estadoActual === 'asignado' ? 'listo' : estadoActual;
  const indice = estados.findIndex((item) => item.id === estadoParaEtapas);
  const IconoEstado = estadoActual === 'cancelado' ? CircleX : indice >= 0 ? estados[indice].icono : Clock3;

  return <main className="grid min-h-screen place-items-center bg-slate-50 p-4"><section className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"><header className="bg-slate-950 px-6 py-5 text-white"><p className="text-xs font-bold uppercase tracking-[.18em] text-orange-300">Seguimiento QR</p><h1 className="mt-1 text-2xl font-black">Estado de tu pedido</h1></header><div className="space-y-5 p-6">{cargando ? <div className="py-10 text-center text-slate-500"><LoaderCircle className="mx-auto animate-spin"/><p className="mt-3">Buscando tu pedido…</p></div> : error ? <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{error}<p className="mt-1 text-xs">Si la enviaste hace poco, pedí ayuda al personal del local.</p></div> : <><div className={`rounded-xl p-4 ${estadoActual==='cancelado'?'bg-rose-50 text-rose-900':'bg-blue-50 text-blue-950'}`}><div className="flex items-center gap-3"><IconoEstado size={27}/><div><p className="text-xs font-bold uppercase tracking-wide">Pedido {pedido.numero_pedido}</p><h2 className="text-xl font-black">{esDelivery ? 'Delivery' : pedido.mesa || 'Pedido QR'}</h2></div></div></div><p className="text-sm font-bold text-slate-700">Total actual: {moneda(pedido.total)}</p>{esDelivery && <div className="grid gap-2 sm:grid-cols-2"><p className="rounded-lg bg-orange-50 p-3 text-sm text-orange-950"><b>Preparación:</b> {etiquetaEstadoSeguimiento(pedido.estado, false)}</p><p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-950"><b>Entrega:</b> {etiquetaEstadoSeguimiento(pedido.delivery_estado, true)}</p></div>}{pedido.ultima_correccion_en && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><strong>El negocio corrigió tu comanda.</strong><p className="mt-1">Revisá el total actualizado. Esta página seguirá comprobando cambios.</p></div>}{estadoActual==='cancelado' ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4"><h3 className="font-black text-rose-900">Pedido cancelado</h3><p className="mt-1 text-sm text-rose-800">El local canceló esta comanda. Consultá al personal si necesitás más información.</p></div> : <div className="space-y-0">{estados.map((etapa,index)=>{const EtapaIcono=etapa.icono;const activa=index<=indice;return <div key={etapa.id} className="relative flex gap-3 pb-5 last:pb-0"><div className="flex flex-col items-center"><span className={`grid h-9 w-9 place-items-center rounded-full ${activa?'bg-emerald-600 text-white':'bg-slate-100 text-slate-400'}`}>{index<indice?<CheckCircle2 size={18}/>:<EtapaIcono size={18}/>}</span>{index<estados.length-1&&<span className={`mt-1 w-0.5 flex-1 ${index<indice?'bg-emerald-500':'bg-slate-200'}`}/>}</div><div className="pt-1"><p className={`font-bold ${activa?'text-slate-900':'text-slate-400'}`}>{etapa.titulo}</p><p className={`text-sm ${activa?'text-slate-600':'text-slate-400'}`}>{etapa.detalle}</p></div></div>;})}</div>}</>}{error&&<button type="button" onClick={()=>{setActualizando(true);setRefreshKey((key)=>key+1);}} disabled={actualizando} className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"><RefreshCw size={15} className={actualizando?'animate-spin':''}/>Reintentar</button>}<p className="border-t border-slate-100 pt-4 text-center text-xs text-slate-500">{actualizadoEn?`Actualizado ${actualizadoEn.toLocaleTimeString('es-PY',{hour:'2-digit',minute:'2-digit'})} · se renueva automáticamente cada 10 segundos`:'Este enlace muestra únicamente el estado de tu comanda.'}</p></div></section></main>;
}
