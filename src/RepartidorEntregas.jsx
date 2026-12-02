import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, Bell, Check, CheckCircle2, ChevronDown, Clock3, MapPin, MapPinned, PackageCheck, Phone, Power, RefreshCw, Star, Truck } from 'lucide-react';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import { useNotificacion } from './NotificacionContext';

const importe = (valor) => `Gs ${Math.round(Number(valor || 0)).toLocaleString('es-PY')}`;
const etiquetaEstado = (estado) => ({ recibido: 'Recibido', preparando: 'Preparando', listo: 'Listo para despacho', asignado: 'Asignado', en_camino: 'En camino', entregado: 'Entregado', cancelado: 'Cancelado' })[estado] || 'Recibido';
const appDeliveryNoMigrada = (error) => /en_linea/i.test(error?.message || '') && /(does not exist|schema cache|not find|unknown)/i.test(error?.message || '');

function PedidoAdminDelivery({ pedido, nombreRepartidor }) {
  const tienePunto = pedido.delivery_latitud != null && pedido.delivery_longitud != null;
  const mapa = tienePunto
    ? `https://www.google.com/maps/dir/?api=1&destination=${pedido.delivery_latitud},${pedido.delivery_longitud}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pedido.delivery_direccion || '')}`;
  const tonos = pedido.delivery_estado === 'entregado' ? 'bg-emerald-100 text-emerald-800'
    : pedido.delivery_estado === 'cancelado' ? 'bg-rose-100 text-rose-800'
      : pedido.delivery_estado === 'en_camino' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-900';
  return <article className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-wide text-orange-700">{pedido.numero_pedido} · {new Date(pedido.creado_en).toLocaleString('es-PY')}</p><h3 className="mt-1 text-lg font-black text-slate-900">{pedido.cliente_nombre || 'Cliente sin nombre'}</h3>{pedido.cliente_telefono && <a href={`tel:${pedido.cliente_telefono}`} className="text-sm font-semibold text-blue-700">{pedido.cliente_telefono}</a>}</div><span className={`rounded-full px-2.5 py-1 text-xs font-black ${tonos}`}>{etiquetaEstado(pedido.delivery_estado)}</span></div>
    <div className="rounded-lg border border-orange-100 bg-orange-50 p-3 text-sm"><p className="text-xs font-bold uppercase text-orange-800">Repartidor asignado</p><p className="mt-1 font-black text-slate-900">{nombreRepartidor}</p></div>
    {pedido.delivery_destinatario && <p className="text-sm text-slate-700">Recibe: <b>{pedido.delivery_destinatario}</b>{pedido.delivery_destinatario_telefono && ` · ${pedido.delivery_destinatario_telefono}`}</p>}
    <div className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-bold text-slate-800"><MapPin size={15} className="mr-1 inline"/>{pedido.delivery_direccion || 'Dirección por confirmar'}</p>{tienePunto && <p className="mt-1 text-xs text-slate-500">{Number(pedido.delivery_latitud).toFixed(6)}, {Number(pedido.delivery_longitud).toFixed(6)}</p>}<a href={mapa} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-blue-700">Ver ubicación / ruta <ArrowUpRight size={13}/></a></div>
    <div className="space-y-1 border-t pt-3 text-sm">{(Array.isArray(pedido.items) ? pedido.items : []).map((item, index) => <p key={`${pedido.id}-${index}`}>{item.cantidad} × {item.nombre}</p>)}</div>
    {pedido.nota && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Nota: {pedido.nota}</p>}
    <div className="flex flex-wrap items-end justify-between gap-2 border-t pt-3 text-sm"><div><p>Total: <b>{importe(pedido.total)}</b></p><p className="text-slate-500">Envío: {importe(pedido.delivery_costo)}{pedido.delivery_metodo_pago ? ` · ${pedido.delivery_metodo_pago}` : ''}</p>{pedido.delivery_efectivo_recibido != null && <p className="text-slate-500">Recibido: {importe(pedido.delivery_efectivo_recibido)} · Vuelto: {importe(pedido.delivery_vuelto)}</p>}{pedido.delivery_calificacion_repartidor && <p className="text-amber-700">Calificación de entrega: ★ {pedido.delivery_calificacion_repartidor}/5</p>}</div></div>
  </article>;
}

function PedidoRepartidorCard({ pedido, guardandoId, onCambiarEstado, onAceptar, enLinea, appDeliveryHabilitada }) {
  const [expandido, setExpandido] = useState(false);
  const tienePunto = pedido.delivery_latitud != null && pedido.delivery_longitud != null;
  const mapa = tienePunto
    ? `https://www.google.com/maps/dir/?api=1&destination=${pedido.delivery_latitud},${pedido.delivery_longitud}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pedido.delivery_direccion || '')}`;
  const entregado = pedido.delivery_estado === 'entregado';
  const enCamino = pedido.delivery_estado === 'en_camino';
  const puedeAceptar = appDeliveryHabilitada && !pedido.delivery_aceptado_en && pedido.delivery_estado === 'asignado';
  const puedeIniciar = (!appDeliveryHabilitada || pedido.delivery_aceptado_en) && pedido.estado === 'completado' && ['asignado', 'listo'].includes(pedido.delivery_estado);
  const resumenItems = (Array.isArray(pedido.items) ? pedido.items : []).slice(0, 2);
  return <article className="delivery-order-card overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="text-[11px] font-black uppercase tracking-wider text-orange-700">Pedido {pedido.numero_pedido}</p><h3 className="mt-1 truncate text-lg font-black text-slate-950">{pedido.cliente_nombre || 'Cliente'}</h3><p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600"><MapPin size={15} className="mt-0.5 shrink-0 text-orange-600"/><span className="line-clamp-2">{pedido.delivery_direccion || 'Dirección por confirmar'}</span></p></div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black ${entregado ? 'bg-emerald-100 text-emerald-800' : enCamino ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-900'}`}>{etiquetaEstado(pedido.delivery_estado)}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="min-w-0 text-sm"><p className="truncate text-slate-600">{resumenItems.map((item) => `${item.cantidad} × ${item.nombre}`).join(' · ') || 'Detalle del pedido'}</p><p className="mt-1 font-black text-slate-950">{importe(pedido.total)} <span className="font-medium text-slate-500">· envío {importe(pedido.delivery_costo)}</span></p></div>
        <button type="button" onClick={() => setExpandido((valor) => !valor)} aria-expanded={expandido} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-bold text-slate-600 hover:bg-slate-100">{expandido ? 'Ocultar' : 'Detalle'}<ChevronDown size={15} className={`transition-transform ${expandido ? 'rotate-180' : ''}`}/></button>
      </div>
    </div>
    {expandido && <div className="space-y-4 border-t border-slate-100 bg-slate-50/70 p-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <a href={mapa} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800"><MapPin size={17} className="text-orange-600"/>Abrir ruta</a>
        {pedido.cliente_telefono ? <a href={`tel:${pedido.cliente_telefono}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800"><Phone size={17} className="text-emerald-600"/>Llamar al cliente</a> : <span className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-500">Sin teléfono registrado</span>}
      </div>
      {pedido.delivery_destinatario && <p className="text-sm text-slate-700">Recibe: <b>{pedido.delivery_destinatario}</b>{pedido.delivery_destinatario_telefono && ` · ${pedido.delivery_destinatario_telefono}`}</p>}
      {tienePunto && <p className="text-xs text-slate-500">Coordenadas: {Number(pedido.delivery_latitud).toFixed(6)}, {Number(pedido.delivery_longitud).toFixed(6)}</p>}
      {pedido.nota && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Nota: {pedido.nota}</p>}
      <div className="space-y-2"><p className="text-[11px] font-black uppercase tracking-wide text-slate-500">Productos</p>{(Array.isArray(pedido.items) ? pedido.items : []).map((item, index) => <div key={`${pedido.id}-${index}`} className="flex justify-between gap-3 text-sm"><span>{item.cantidad} × {item.nombre}</span>{item.precio != null && <b>{importe(Number(item.precio) * Number(item.cantidad || 1))}</b>}</div>)}</div>
      <div className="space-y-2 rounded-xl bg-white p-3">
        {[['Asignado', true], ['En camino', enCamino || entregado], ['Entregado', entregado]].map(([label, completado], index) => <div key={label} className="flex items-center gap-2 text-sm"><span className={`grid h-6 w-6 place-items-center rounded-full ${completado ? 'bg-emerald-100 text-emerald-700' : index === 1 && enCamino ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-400'}`}><CheckCircle2 size={15}/></span><span className={completado ? 'font-bold text-slate-800' : 'text-slate-400'}>{label}</span></div>)}
      </div>
      {puedeAceptar ? <button type="button" disabled={guardandoId === pedido.id || !enLinea} onClick={() => onAceptar(pedido)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-black text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"><Check size={18}/>{guardandoId === pedido.id ? 'Aceptando…' : enLinea ? 'Aceptar pedido' : 'Ponete en línea para aceptar'}</button> : puedeIniciar ? <button type="button" disabled={guardandoId === pedido.id} onClick={() => onCambiarEstado(pedido, 'en_camino')} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-black text-white shadow-sm transition hover:bg-orange-600 disabled:opacity-50"><Truck size={18}/>{guardandoId === pedido.id ? 'Actualizando…' : 'Iniciar entrega'}</button> : enCamino ? <button type="button" disabled={guardandoId === pedido.id} onClick={() => onCambiarEstado(pedido, 'entregado')} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"><PackageCheck size={18}/>{guardandoId === pedido.id ? 'Guardando…' : 'Confirmar entrega y cobro'}</button> : <p className="rounded-lg bg-slate-100 px-3 py-2 text-center text-xs font-semibold text-slate-600">Esperando que el local confirme el pedido.</p>}
    </div>}
  </article>;
}

export default function RepartidorEntregas({ perfilUsuario, seccionActiva = 'inicio', onSeccionChange = () => {} }) {
  const empresa = useEmpresaInfo();
  const empresaId = perfilUsuario?.empresa_id || empresa?.id;
  const authUserId = perfilUsuario?.auth_user_id;
  const nombreRol = String(perfilUsuario?.roles?.nombre || '').toLocaleLowerCase('es');
  const esAdminDelivery = nombreRol.includes('admin')
    || perfilUsuario?.roles?.permisos?.ventas_pos?.['Acceder al Punto de Venta'] === true;
  const { notificar } = useNotificacion();
  const [pedidos, setPedidos] = useState([]);
  const [repartidor, setRepartidor] = useState(null);
  const [nombresRepartidores, setNombresRepartidores] = useState({});
  const [filtroAdmin, setFiltroAdmin] = useState('activos');
  const [busquedaAdmin, setBusquedaAdmin] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardandoId, setGuardandoId] = useState('');
  const [error, setError] = useState('');
  const [pedidoParaFinalizar, setPedidoParaFinalizar] = useState(null);
  const [montoEfectivo, setMontoEfectivo] = useState('');
  const [activandoAvisos, setActivandoAvisos] = useState(false);
  const [avisosActivos, setAvisosActivos] = useState(false);
  const [ultimaEntrega, setUltimaEntrega] = useState(null);
  const [calificacionEntrega, setCalificacionEntrega] = useState(0);
  const [appDeliveryHabilitada, setAppDeliveryHabilitada] = useState(false);

  useEffect(() => {
    let vigente = true;
    const revisarSuscripcion = async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      try {
        const registration = await navigator.serviceWorker.getRegistration('/');
        const subscription = await registration?.pushManager.getSubscription();
        if (vigente) setAvisosActivos(!!subscription && Notification.permission === 'granted');
      } catch { if (vigente) setAvisosActivos(false); }
    };
    revisarSuscripcion();
    return () => { vigente = false; };
  }, []);

  const activarAvisos = async () => {
    if (!empresaId || !authUserId) return;
    if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      return notificar.error('Este navegador no admite avisos Push. En iPhone, agregá PyPos a la pantalla de inicio y abrilo desde ese ícono.');
    }
    const esIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (esIOS && !instalado) return notificar.error('En iPhone: Compartir → Añadir a pantalla de inicio. Después abrí PyPos desde el nuevo ícono y activá los avisos.');
    if (Notification.permission === 'denied') return notificar.error('Los avisos están bloqueados en el navegador. Habilitalos en la configuración del sitio y volvé a intentar.');

    setActivandoAvisos(true);
    try {
      const permiso = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permiso !== 'granted') throw new Error('Aceptá el permiso de notificaciones para recibir pedidos asignados.');
      const { data: clave, error: errorClave } = await supabase.functions.invoke('delivery-push', { body: { action: 'public-key' } });
      if (errorClave || !clave?.publicKey) throw new Error(errorClave?.message || clave?.error || 'No se pudo preparar el aviso Push en Supabase.');
      const registro = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const base64 = clave.publicKey.replace(/-/g, '+').replace(/_/g, '/');
      const padding = '='.repeat((4 - base64.length % 4) % 4);
      const applicationServerKey = Uint8Array.from(atob(base64 + padding), (caracter) => caracter.charCodeAt(0));
      const suscripcion = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      const jsonSuscripcion = suscripcion.toJSON();
      const { error: errorGuardar } = await supabase.from('delivery_push_suscripciones').upsert({
        empresa_id: empresaId,
        usuario_auth_id: authUserId,
        endpoint: jsonSuscripcion.endpoint,
        p256dh: jsonSuscripcion.keys?.p256dh,
        auth: jsonSuscripcion.keys?.auth,
        actualizado_en: new Date().toISOString(),
      }, { onConflict: 'endpoint' });
      if (errorGuardar) throw new Error(errorGuardar.message);
      setAvisosActivos(true);
      notificar.exito('Avisos activados en este celular. Te llegará una notificación cuando te asignen un pedido.');
    } catch (errorPush) {
      notificar.error(`No se pudieron activar los avisos: ${errorPush.message}`);
    } finally {
      setActivandoAvisos(false);
    }
  };

  const cargar = useCallback(async () => {
    if (!empresaId || !authUserId) { setCargando(false); return; }
    setCargando(true);
    setError('');
    if (esAdminDelivery) {
      const cargarTodosLosPedidos = async () => {
        const todos = [];
        for (let pagina = 0; pagina < 50; pagina += 1) {
          const desde = pagina * 1000;
          const { data, error } = await supabase.from('pedidos').select('*').eq('empresa_id', empresaId).eq('delivery_tipo', 'delivery').order('creado_en', { ascending: false }).range(desde, desde + 999);
          if (error) return { data: null, error };
          todos.push(...(data || []));
          if ((data || []).length < 1000) break;
        }
        return { data: todos, error: null };
      };
      const cargarRepartidores = async () => {
        let respuesta = await supabase.from('delivery_repartidores').select('usuario_auth_id,vehiculo,activo,en_linea').eq('empresa_id', empresaId);
        if (appDeliveryNoMigrada(respuesta.error)) {
          respuesta = await supabase.from('delivery_repartidores').select('usuario_auth_id,vehiculo,activo').eq('empresa_id', empresaId);
          respuesta.data = (respuesta.data || []).map((item) => ({ ...item, en_linea: false }));
        }
        return respuesta;
      };
      const [respuestaPedidos, respuestaRepartidores, respuestaUsuarios] = await Promise.all([
        cargarTodosLosPedidos(),
        cargarRepartidores(),
        supabase.from('usuarios').select('auth_user_id,nombre,apellido').eq('empresa_id', empresaId),
      ]);
      const fallo = respuestaPedidos.error || respuestaRepartidores.error || respuestaUsuarios.error;
      if (fallo) {
        setError(`No se pudieron cargar todas las entregas de la empresa: ${fallo.message}`);
        setPedidos([]);
        setNombresRepartidores({});
        setCargando(false);
        return;
      }
      const nombresUsuarios = new Map((respuestaUsuarios.data || []).map((usuario) => [usuario.auth_user_id, [usuario.nombre, usuario.apellido].filter(Boolean).join(' ').trim()]));
      setNombresRepartidores(Object.fromEntries((respuestaRepartidores.data || []).map((item) => [item.usuario_auth_id, `${nombresUsuarios.get(item.usuario_auth_id) || 'Repartidor'}${item.vehiculo ? ` · ${item.vehiculo}` : ''} · ${item.en_linea ? 'En línea' : 'Fuera de línea'}`])));
      setPedidos(respuestaPedidos.data || []);
      setRepartidor({ administrador: true });
      setCargando(false);
      return;
    }
    let respuestaAsignacion = await supabase
      .from('delivery_repartidores')
      .select('empresa_id, usuario_auth_id, vehiculo, activo, en_linea')
      .eq('empresa_id', empresaId)
      .eq('usuario_auth_id', authUserId)
      .eq('activo', true)
      .maybeSingle();
    const faltaMigracionDeliveryApp = appDeliveryNoMigrada(respuestaAsignacion.error);
    if (faltaMigracionDeliveryApp) {
      respuestaAsignacion = await supabase.from('delivery_repartidores')
        .select('empresa_id, usuario_auth_id, vehiculo, activo')
        .eq('empresa_id', empresaId).eq('usuario_auth_id', authUserId).eq('activo', true).maybeSingle();
      if (respuestaAsignacion.data) respuestaAsignacion.data.en_linea = false;
    }
    const { data: asignacion, error: errorAsignacion } = respuestaAsignacion;
    if (errorAsignacion) {
      setError(`No se pudo verificar tu acceso a Delivery: ${errorAsignacion.message}`);
      setRepartidor(null);
      setPedidos([]);
      setCargando(false);
      return;
    }
    setAppDeliveryHabilitada(!faltaMigracionDeliveryApp);
    setRepartidor(asignacion);
    if (!asignacion) { setPedidos([]); setCargando(false); return; }
    const { data, error: errorPedidos } = await supabase
      .from('pedidos')
      .select('*')
      .eq('empresa_id', empresaId)
      .eq('delivery_tipo', 'delivery')
      .eq('delivery_repartidor_id', authUserId)
      .order('creado_en', { ascending: false })
      .limit(100);
    if (errorPedidos) setError(`No se pudieron cargar tus entregas: ${errorPedidos.message}`);
    setPedidos(data || []);
    setCargando(false);
  }, [empresaId, authUserId, esAdminDelivery]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    if (!empresaId || !authUserId) return undefined;
    const channel = supabase.channel(`mis-entregas-${empresaId}-${authUserId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos', filter: `empresa_id=eq.${empresaId}` }, cargar)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [empresaId, authUserId, cargar]);

  const cambiarEstado = async (pedido, estadoNuevo) => {
    if (estadoNuevo === 'entregado') {
      setPedidoParaFinalizar(pedido);
      setMontoEfectivo('');
      return;
    }
    setGuardandoId(pedido.id);
    const { error: errorActualizacion } = await supabase.rpc('actualizar_estado_pedido_delivery_repartidor', {
      p_pedido_id: pedido.id,
      p_estado_nuevo: estadoNuevo,
    });
    setGuardandoId('');
    if (errorActualizacion) return notificar.error(`No se pudo actualizar el pedido: ${errorActualizacion.message}`);
    setPedidos((actuales) => actuales.map((item) => item.id === pedido.id ? { ...item, delivery_estado: estadoNuevo } : item));
    notificar.exito(estadoNuevo === 'entregado' ? `Pedido ${pedido.numero_pedido} marcado como entregado.` : `Pedido ${pedido.numero_pedido} marcado en camino.`);
  };

  const cambiarDisponibilidad = async () => {
    if (!repartidor || guardandoId === 'disponibilidad') return;
    setGuardandoId('disponibilidad');
    const nuevoEstado = !repartidor.en_linea;
    const { data, error: errorDisponibilidad } = await supabase.rpc('configurar_estado_repartidor_delivery', { p_empresa_id: empresaId, p_en_linea: nuevoEstado });
    setGuardandoId('');
    if (errorDisponibilidad) return notificar.error(`No se pudo actualizar tu disponibilidad: ${errorDisponibilidad.message}. Aplicá database/migration_restaurante_delivery_repartidor_app.sql en Supabase.`);
    setRepartidor((actual) => actual ? { ...actual, en_linea: data?.en_linea ?? nuevoEstado } : actual);
    notificar.exito(nuevoEstado ? 'Ahora estás en línea y podés aceptar los pedidos que te asignen.' : 'Quedaste fuera de línea. Los pedidos ya asignados siguen en tu cuenta.');
  };

  const aceptarPedido = async (pedido) => {
    setGuardandoId(pedido.id);
    const { data, error: errorAceptar } = await supabase.rpc('aceptar_pedido_delivery_repartidor', { p_pedido_id: pedido.id });
    setGuardandoId('');
    if (errorAceptar) return notificar.error(`No se pudo aceptar el pedido: ${errorAceptar.message}`);
    setPedidos((actuales) => actuales.map((item) => item.id === pedido.id ? { ...item, delivery_aceptado_en: data?.delivery_aceptado_en || new Date().toISOString() } : item));
    notificar.exito(`Aceptaste el pedido ${pedido.numero_pedido}.`);
  };

  const calificarEntrega = async (pedidoId, nota) => {
    setGuardandoId(`calificar-${pedidoId}`);
    const { data, error: errorNota } = await supabase.rpc('calificar_entrega_delivery_repartidor', {
      p_pedido_id: pedidoId,
      p_calificacion: nota,
    });
    setGuardandoId('');
    if (errorNota) return notificar.error(`No se pudo guardar la calificación: ${errorNota.message}`);
    setCalificacionEntrega(Number(data?.calificacion || nota));
    setPedidos((actuales) => actuales.map((pedido) => pedido.id === pedidoId ? { ...pedido, delivery_calificacion_repartidor: Number(data?.calificacion || nota) } : pedido));
    notificar.exito('Calificación guardada.');
  };

  const confirmarEntrega = async (event) => {
    event.preventDefault();
    if (!pedidoParaFinalizar) return;
    const recibido = Number(montoEfectivo);
    if (!Number.isFinite(recibido) || recibido < Number(pedidoParaFinalizar.total || 0)) return;
    setGuardandoId(pedidoParaFinalizar.id);
    const { data, error: errorActualizacion } = await supabase.rpc('finalizar_entrega_pedido_delivery_repartidor', {
      p_pedido_id: pedidoParaFinalizar.id,
      p_monto_efectivo: recibido,
    });
    setGuardandoId('');
    if (errorActualizacion) return notificar.error(`No se pudo registrar la entrega y el cobro: ${errorActualizacion.message}`);
    setPedidos((actuales) => actuales.map((item) => item.id === pedidoParaFinalizar.id ? {
      ...item,
      delivery_estado: 'entregado',
      delivery_efectivo_recibido: Number(data?.efectivo_recibido ?? recibido),
      delivery_vuelto: Number(data?.vuelto ?? (recibido - Number(pedidoParaFinalizar.total || 0))),
    } : item));
    setUltimaEntrega({
      pedido: pedidoParaFinalizar,
      recibido: Number(data?.efectivo_recibido ?? recibido),
      vuelto: Number(data?.vuelto ?? (recibido - Number(pedidoParaFinalizar.total || 0))),
    });
    notificar.exito(`Pedido ${pedidoParaFinalizar.numero_pedido} entregado. Vuelto: ${importe(data?.vuelto ?? recibido - Number(pedidoParaFinalizar.total || 0))}.`);
    setPedidoParaFinalizar(null);
    setMontoEfectivo('');
  };

  const activos = pedidos.filter((pedido) => !['entregado', 'cancelado'].includes(pedido.delivery_estado));
  const finalizados = pedidos.filter((pedido) => ['entregado', 'cancelado'].includes(pedido.delivery_estado));
  const consultaAdmin = busquedaAdmin.trim().toLocaleLowerCase('es');
  const pedidosAdminFiltrados = pedidos.filter((pedido) => {
    const courier = nombresRepartidores[pedido.delivery_repartidor_id] || 'Sin repartidor';
    const coincideFiltro = filtroAdmin === 'todos'
      || (filtroAdmin === 'activos' && !['entregado', 'cancelado'].includes(pedido.delivery_estado))
      || (filtroAdmin === 'sin_asignar' && !pedido.delivery_repartidor_id && !['entregado', 'cancelado'].includes(pedido.delivery_estado))
      || (filtroAdmin === 'entregados' && pedido.delivery_estado === 'entregado')
      || (filtroAdmin === 'cancelados' && pedido.delivery_estado === 'cancelado');
    const texto = `${pedido.numero_pedido || ''} ${pedido.cliente_nombre || ''} ${pedido.cliente_telefono || ''} ${pedido.delivery_destinatario || ''} ${pedido.delivery_direccion || ''} ${courier}`.toLocaleLowerCase('es');
    return coincideFiltro && (!consultaAdmin || texto.includes(consultaAdmin));
  });
  const nombreRepartidor = [perfilUsuario?.nombre, perfilUsuario?.apellido].filter(Boolean).join(' ').trim() || 'Repartidor';
  const pedidosEnCamino = activos.filter((pedido) => pedido.delivery_estado === 'en_camino');
  const pendientesAceptar = pedidos.filter((pedido) => pedido.delivery_estado === 'asignado' && !pedido.delivery_aceptado_en);
  const pedidosAceptados = activos.filter((pedido) => pedido.delivery_estado === 'en_camino' || pedido.delivery_aceptado_en);
  const hoyPY = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Asuncion' });
  const pedidosHoy = pedidos.filter((pedido) => new Date(pedido.creado_en || 0).toLocaleDateString('en-CA', { timeZone: 'America/Asuncion' }) === hoyPY).length;
  const entregadosHoy = finalizados.filter((pedido) => pedido.delivery_estado === 'entregado' && new Date(pedido.delivery_actualizado_en || pedido.creado_en || 0).toLocaleDateString('en-CA', { timeZone: 'America/Asuncion' }) === hoyPY).length;
  const renderPedidos = (lista) => lista.length
    ? <div className="grid gap-3 lg:grid-cols-2">{lista.map((pedido) => <PedidoRepartidorCard key={pedido.id} pedido={pedido} guardandoId={guardandoId} onCambiarEstado={cambiarEstado} onAceptar={aceptarPedido} enLinea={!!repartidor?.en_linea} appDeliveryHabilitada={appDeliveryHabilitada}/>)}</div>
    : null;
  const panelAvisos = <div className="flex flex-col gap-3 rounded-2xl border border-slate-700 bg-[#202226] p-4 sm:flex-row sm:items-center sm:justify-between">
    <p className="flex items-center gap-2 text-sm font-semibold text-slate-100"><Bell size={18} className={avisosActivos ? 'text-emerald-400' : 'text-orange-400'}/>{avisosActivos ? 'Este celular recibirá avisos cuando te asignen una entrega.' : 'Activá los avisos para enterarte cuando te asignen una entrega.'}</p>
    {!avisosActivos && <button type="button" onClick={activarAvisos} disabled={activandoAvisos} className="min-h-11 rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-white transition hover:bg-orange-600 disabled:opacity-50">{activandoAvisos ? 'Activando…' : 'Activar avisos en este celular'}</button>}
  </div>;
  const contenidoRepartidor = !repartidor ? null : <>
    {seccionActiva === 'inicio' && <section className="space-y-4">
      <div className="delivery-welcome-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700 p-4 sm:p-5">
        <div className="flex items-center gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-full border-2 border-orange-500 bg-slate-900 text-orange-400"><Truck size={27}/></span><div><p className="text-xs font-bold text-slate-400">PyPos Delivery · Repartidor en acción</p><h2 className="text-xl font-black text-white">Hola, {nombreRepartidor} 👋</h2><p className="text-sm text-slate-300">Listo para entregar{repartidor.vehiculo ? ` · ${repartidor.vehiculo}` : ''}</p></div></div>
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold ${repartidor.en_linea ? 'bg-emerald-950/70 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}><span className={`h-2.5 w-2.5 rounded-full ${repartidor.en_linea ? 'bg-emerald-400' : 'bg-slate-500'}`}/>{repartidor.en_linea ? 'En línea' : 'Fuera de línea'}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <article className="delivery-stat-card rounded-2xl border border-slate-700 p-3 text-center sm:p-4"><Truck size={19} className="mx-auto text-orange-400"/><p className="mt-2 text-2xl font-black text-white">{pedidosHoy}</p><p className="text-[11px] font-bold text-slate-300 sm:text-xs">Pedidos hoy</p></article>
        <article className="delivery-stat-card rounded-2xl border border-slate-700 p-3 text-center sm:p-4"><CheckCircle2 size={19} className="mx-auto text-emerald-400"/><p className="mt-2 text-2xl font-black text-white">{entregadosHoy}</p><p className="text-[11px] font-bold text-slate-300 sm:text-xs">Entregados</p></article>
        <article className="delivery-stat-card rounded-2xl border border-slate-700 p-3 text-center sm:p-4"><Clock3 size={19} className="mx-auto text-blue-400"/><p className="mt-2 text-2xl font-black text-white">{pedidosEnCamino.length}</p><p className="text-[11px] font-bold text-slate-300 sm:text-xs">En proceso</p></article>
      </div>
      <button type="button" onClick={cambiarDisponibilidad} disabled={guardandoId === 'disponibilidad' || !appDeliveryHabilitada} aria-pressed={!!repartidor.en_linea} className={`flex min-h-16 w-full items-center justify-between rounded-2xl border px-4 text-left transition disabled:opacity-60 ${repartidor.en_linea ? 'border-orange-500 bg-orange-950/35' : 'border-slate-700 bg-[#202226]'}`}><span className="flex items-center gap-3"><span className={`h-3 w-3 rounded-full ${repartidor.en_linea ? 'bg-emerald-500' : 'bg-slate-500'}`}/><span><b className="block text-white">{guardandoId === 'disponibilidad' ? 'Actualizando…' : repartidor.en_linea ? 'Estás en línea' : 'Estás fuera de línea'}</b><small className="text-slate-300">{!appDeliveryHabilitada ? 'Actualizá Supabase para activar disponibilidad' : repartidor.en_linea ? 'Podés aceptar los pedidos que te asignen' : 'Activá para recibir pedidos asignados'}</small></span></span><span className={`grid h-8 w-14 place-items-center rounded-full ${repartidor.en_linea ? 'bg-orange-500' : 'bg-slate-700'}`}><Power size={17} className="text-white"/></span></button>
      {panelAvisos}
      {ultimaEntrega && <section role="status" className="delivery-success-card rounded-2xl border border-emerald-700 p-5 text-center text-white"><span className="delivery-success-check mx-auto grid h-20 w-20 place-items-center rounded-full bg-emerald-500"><Check size={46} strokeWidth={3}/></span><h3 className="mt-3 text-2xl font-black">¡Entrega exitosa!</h3><p className="mt-1 text-emerald-100">Pedido {ultimaEntrega.pedido.numero_pedido}</p><div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-black/20 p-3 text-sm"><p>Recibido<br/><b>{importe(ultimaEntrega.recibido)}</b></p><p>Vuelto<br/><b>{importe(ultimaEntrega.vuelto)}</b></p></div><div className="mt-4 rounded-xl bg-white/10 p-3"><p className="text-sm font-bold">Calificación de la entrega</p><div className="mt-2 flex justify-center gap-1" role="group" aria-label="Calificación de la entrega">{[1,2,3,4,5].map((nota) => <button key={nota} type="button" disabled={guardandoId === `calificar-${ultimaEntrega.pedido.id}`} onClick={() => calificarEntrega(ultimaEntrega.pedido.id, nota)} aria-label={`${nota} estrellas`} className="p-1 disabled:opacity-50"><Star size={28} className={nota <= calificacionEntrega ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}/></button>)}</div></div><p className="mt-4 text-lg font-black">¡Gracias por tu trabajo!</p><button type="button" onClick={() => { setUltimaEntrega(null); setCalificacionEntrega(0); onSeccionChange('pedidos'); }} className="mt-4 min-h-11 w-full rounded-xl bg-orange-500 px-5 py-2.5 font-black text-white">Continuar</button></section>}
      {pendientesAceptar.length > 0 && <><div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-lg font-black text-white"><Bell size={19} className="text-orange-400"/>Pedidos asignados</h3><span className="grid h-7 min-w-7 place-items-center rounded-full bg-orange-500 px-2 text-sm font-black text-white">{pendientesAceptar.length}</span></div>{renderPedidos(pendientesAceptar.slice(0, 2))}</>}
      <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-black text-white">Mis entregas</h3>{pedidosAceptados.length > 2 && <button type="button" onClick={() => onSeccionChange('pedidos')} className="text-sm font-bold text-orange-400">Ver todos</button>}</div>
      {renderPedidos(pedidosAceptados.slice(0, 2))}
      {!cargando && !pendientesAceptar.length && !pedidosAceptados.length && <div className="rounded-2xl border border-dashed border-slate-700 bg-[#202226] p-8 text-center text-sm text-slate-300">Todavía no tenés pedidos asignados. Cuando el local te asigne uno, aparecerá aquí.</div>}
    </section>}
    {seccionActiva === 'pedidos' && <section className="space-y-4"><header className="flex items-end justify-between gap-2"><div><p className="text-xs font-black uppercase tracking-widest text-orange-400">Mi trabajo</p><h2 className="text-2xl font-black text-white">Pedidos asignados</h2></div><span className="rounded-full bg-orange-500 px-3 py-1 text-sm font-black text-white">{activos.length}</span></header>{renderPedidos(pendientesAceptar)}{renderPedidos(pedidosAceptados)}{!cargando && !activos.length && <div className="rounded-2xl border border-dashed border-slate-700 bg-[#202226] p-8 text-center text-sm text-slate-300">No hay pedidos pendientes. Cuando el local te asigne uno, aparecerá aquí.</div>}{finalizados.length > 0 && <details className="rounded-2xl border border-slate-700 bg-[#202226] p-4"><summary className="cursor-pointer font-bold text-white">Entregas finalizadas ({finalizados.length})</summary><div className="mt-3 divide-y divide-slate-700">{finalizados.map((pedido) => <div key={pedido.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm text-slate-200"><span><b>{pedido.numero_pedido}</b> · {pedido.cliente_nombre} · {pedido.delivery_direccion}{pedido.delivery_estado === 'entregado' && <> · Recibido {importe(pedido.delivery_efectivo_recibido)} · vuelto {importe(pedido.delivery_vuelto)}{pedido.delivery_calificacion_repartidor ? ` · ★ ${pedido.delivery_calificacion_repartidor}/5` : ''}</>}</span><span className={`rounded-full px-2 py-1 text-xs font-bold ${pedido.delivery_estado === 'entregado' ? 'bg-emerald-900 text-emerald-200' : 'bg-red-900 text-red-200'}`}>{pedido.delivery_estado === 'entregado' ? 'Entregado' : 'Cancelado'}</span></div>)}</div></details>}</section>}
    {seccionActiva === 'mapa' && <section className="space-y-4"><div><p className="text-xs font-black uppercase tracking-widest text-orange-400">Navegación</p><h2 className="flex items-center gap-2 text-2xl font-black text-white"><MapPinned size={22} className="text-orange-400"/>Rutas de entrega</h2><p className="mt-1 text-sm text-slate-300">Abrí la ruta hacia cada cliente en Google Maps.</p></div>{activos.length ? <div className="grid gap-3">{activos.map((pedido) => { const destino = pedido.delivery_latitud != null && pedido.delivery_longitud != null ? `${pedido.delivery_latitud},${pedido.delivery_longitud}` : pedido.delivery_direccion || ''; const url = pedido.delivery_latitud != null && pedido.delivery_longitud != null ? `https://www.google.com/maps/dir/?api=1&destination=${pedido.delivery_latitud},${pedido.delivery_longitud}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destino)}`; return <article key={pedido.id} className="flex flex-col gap-3 rounded-2xl border border-slate-700 bg-[#202226] p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-black uppercase text-orange-400">{pedido.numero_pedido} · {etiquetaEstado(pedido.delivery_estado)}</p><p className="mt-1 flex gap-2 font-bold text-white"><MapPin size={17} className="shrink-0 text-orange-400"/>{pedido.delivery_direccion || 'Dirección por confirmar'}</p><p className="mt-1 text-xs text-slate-400">{pedido.cliente_nombre}{destino.includes(',') && pedido.delivery_latitud != null ? ` · ${Number(pedido.delivery_latitud).toFixed(5)}, ${Number(pedido.delivery_longitud).toFixed(5)}` : ''}</p></div><a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2 text-sm font-black text-white hover:bg-orange-600"><MapPin size={17}/>Abrir mapa</a></article>; })}</div> : <div className="rounded-2xl border border-dashed border-slate-700 bg-[#202226] p-8 text-center text-sm text-slate-300">No tenés destinos asignados todavía.</div>}</section>}
    {seccionActiva === 'perfil' && <section className="space-y-4"><div><p className="text-xs font-black uppercase tracking-widest text-orange-400">Cuenta</p><h2 className="text-2xl font-black text-white">Mi perfil</h2></div><article className="flex items-center gap-4 rounded-2xl border border-slate-700 bg-[#202226] p-5"><span className="grid h-16 w-16 place-items-center rounded-full border-2 border-orange-500 bg-slate-900 text-orange-400"><Truck size={30}/></span><div><h3 className="text-lg font-black text-white">{nombreRepartidor}</h3><p className="text-sm text-slate-300">Repartidor PyPos</p><p className="mt-1 text-xs text-slate-400">{repartidor.vehiculo || 'Vehículo no especificado'}</p></div></article>{panelAvisos}<p className="rounded-xl border border-slate-700 bg-[#202226] p-4 text-sm text-slate-300">Tus pedidos aparecen aquí después de que el administrador te los asigne. Al entregarlos, registrá el efectivo recibido; el sistema calcula el vuelto y guarda los datos para facturar desde el POS.</p></section>}
  </>;

  return <div className={esAdminDelivery ? 'space-y-5' : 'delivery-courier-shell space-y-4 rounded-2xl bg-[#111315] p-3 pb-5 text-white sm:p-5'}>
    <header className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${esAdminDelivery ? 'border-slate-200 bg-white' : 'border-slate-700 bg-[#17191b]'}`}>
      <div><h2 className={`flex items-center gap-2 text-lg font-black ${esAdminDelivery ? 'text-slate-900' : 'text-white'}`}><Truck size={20} className="text-orange-500"/>PyPos Delivery</h2><p className={`mt-1 text-sm ${esAdminDelivery ? 'text-slate-500' : 'text-slate-300'}`}>{esAdminDelivery ? 'Vista de administrador · todas las entregas y repartidores asignados.' : `${nombreRepartidor}${repartidor?.vehiculo ? ` · ${repartidor.vehiculo}` : ''}`}</p></div>
      <button type="button" onClick={cargar} disabled={cargando} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm font-bold"><RefreshCw size={15} className={cargando ? 'animate-spin' : ''}/>Actualizar</button>
    </header>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {!error && !cargando && !repartidor && <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Tu usuario todavía no está habilitado como repartidor. Pedile al administrador que lo active en <b>Restaurante → Delivery · Repartidores</b>.</div>}
    {esAdminDelivery && repartidor?.administrador ? <section className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4"><div className="rounded-xl border bg-white p-4"><p className="text-xs font-bold uppercase text-slate-500">Entregas en pantalla</p><p className="mt-1 text-2xl font-black">{pedidos.length}</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-bold uppercase text-amber-800">Activas</p><p className="mt-1 text-2xl font-black text-amber-900">{activos.length}</p></div><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase text-emerald-800">Entregadas</p><p className="mt-1 text-2xl font-black text-emerald-900">{pedidos.filter((p) => p.delivery_estado === 'entregado').length}</p></div><div className="rounded-xl border border-rose-200 bg-rose-50 p-4"><p className="text-xs font-bold uppercase text-rose-800">Canceladas</p><p className="mt-1 text-2xl font-black text-rose-900">{pedidos.filter((p) => p.delivery_estado === 'cancelado').length}</p></div></div>
      <div className="flex flex-col gap-2 sm:flex-row"><input value={busquedaAdmin} onChange={(event) => setBusquedaAdmin(event.target.value)} placeholder="Buscar pedido, cliente, destinatario, dirección o repartidor…" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"/><select value={filtroAdmin} onChange={(event) => setFiltroAdmin(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"><option value="activos">Entregas activas</option><option value="sin_asignar">Sin repartidor asignado</option><option value="entregados">Entregadas</option><option value="cancelados">Canceladas</option><option value="todos">Todas las entregas</option></select></div>
      {cargando ? <p className="rounded-xl border bg-white p-8 text-center text-slate-500">Cargando entregas de la empresa…</p> : pedidosAdminFiltrados.length ? <div className="grid gap-3 lg:grid-cols-2">{pedidosAdminFiltrados.map((pedido) => <PedidoAdminDelivery key={pedido.id} pedido={pedido} nombreRepartidor={nombresRepartidores[pedido.delivery_repartidor_id] || 'Sin repartidor asignado'}/>)}</div> : <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">No hay entregas para este filtro.</div>}
    </section> : !esAdminDelivery && repartidor ? contenidoRepartidor : repartidor && <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-blue-950"><Bell size={17}/>{avisosActivos ? 'Este celular recibirá avisos de nuevos pedidos.' : 'Activá los avisos para enterarte cuando te asignen una entrega.'}</p>
        {!avisosActivos && <button type="button" onClick={activarAvisos} disabled={activandoAvisos} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{activandoAvisos ? 'Activando…' : 'Activar avisos en este celular'}</button>}
      </div>
      <div className="flex items-center justify-between gap-3"><h3 className="font-black text-slate-800">Pendientes de entrega</h3><span className="rounded-full bg-orange-100 px-2.5 py-1 text-xs font-black text-orange-800">{activos.length}</span></div>
      {cargando ? <p className="rounded-xl border bg-white p-8 text-center text-slate-500">Cargando tus pedidos…</p> : activos.length ? <div className="grid gap-3 lg:grid-cols-2">{activos.map((pedido) => {
        const tienePunto = pedido.delivery_latitud != null && pedido.delivery_longitud != null;
        const mapa = tienePunto ? `https://www.google.com/maps/dir/?api=1&destination=${pedido.delivery_latitud},${pedido.delivery_longitud}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pedido.delivery_direccion || '')}`;
        return <article key={pedido.id} className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase text-orange-700">{pedido.numero_pedido} · {new Date(pedido.creado_en).toLocaleString('es-PY')}</p><h4 className="mt-1 text-lg font-black">{pedido.cliente_nombre}</h4></div><span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-bold text-blue-800">{etiquetaEstado(pedido.delivery_estado)}</span></div>
          {pedido.cliente_telefono && <a href={`tel:${pedido.cliente_telefono}`} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700"><Phone size={15}/>{pedido.cliente_telefono}</a>}
          {pedido.delivery_destinatario && <p className="text-sm text-slate-700">Recibe: <b>{pedido.delivery_destinatario}</b>{pedido.delivery_destinatario_telefono && ` · ${pedido.delivery_destinatario_telefono}`}</p>}
          <div className="rounded-lg bg-slate-50 p-3 text-sm"><p className="font-bold text-slate-800"><MapPin size={15} className="mr-1 inline"/>{pedido.delivery_direccion || 'Dirección por confirmar'}</p>{tienePunto && <p className="mt-1 text-xs text-slate-500">{Number(pedido.delivery_latitud).toFixed(6)}, {Number(pedido.delivery_longitud).toFixed(6)}</p>}<a href={mapa} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-blue-700">Abrir ruta en Google Maps <ArrowUpRight size={13}/></a></div>
          <div className="space-y-1 border-t pt-3 text-sm">{(pedido.items || []).map((item, index) => <p key={`${pedido.id}-${index}`}>{item.cantidad} × {item.nombre}</p>)}</div>
          {pedido.nota && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">Nota: {pedido.nota}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><div className="text-sm"><p>Total: <b>{importe(pedido.total)}</b></p><p className="text-slate-500">Envío: {importe(pedido.delivery_costo)}{pedido.delivery_pago_con ? ` · paga con ${importe(pedido.delivery_pago_con)}` : ''}</p></div>{pedido.estado === 'completado' && ['asignado','listo'].includes(pedido.delivery_estado) ? <button type="button" disabled={guardandoId === pedido.id} onClick={() => cambiarEstado(pedido, 'en_camino')} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-black text-white hover:bg-blue-800 disabled:opacity-50"><Truck size={17}/>{guardandoId === pedido.id ? 'Guardando…' : 'Iniciar entrega'}</button> : pedido.delivery_estado === 'en_camino' ? <button type="button" disabled={guardandoId === pedido.id} onClick={() => cambiarEstado(pedido, 'entregado')} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50"><CheckCircle2 size={17}/>{guardandoId === pedido.id ? 'Guardando…' : 'Marcar entregado'}</button> : <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600">Esperando que cocina lo deje listo</span>}</div>
        </article>;
      })}</div> : <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">No tenés pedidos pendientes asignados.</div>}
      {finalizados.length > 0 && <details className="rounded-xl border bg-white p-4"><summary className="cursor-pointer font-bold text-slate-700">Entregas finalizadas ({finalizados.length})</summary><div className="mt-3 divide-y">{finalizados.map((pedido) => <div key={pedido.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span><b>{pedido.numero_pedido}</b> · {pedido.cliente_nombre} · {pedido.delivery_direccion}{pedido.delivery_estado === 'entregado' && <> · Recibido {importe(pedido.delivery_efectivo_recibido)} · vuelto {importe(pedido.delivery_vuelto)}</>}</span><span className={`rounded-full px-2 py-1 text-xs font-bold ${pedido.delivery_estado === 'entregado' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{pedido.delivery_estado === 'entregado' ? 'Entregado' : 'Cancelado'}</span></div>)}</div></details>}
    </>}
    {pedidoParaFinalizar && <div role="dialog" aria-modal="true" aria-labelledby="delivery-cobro-title" className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/55 p-4"><form onSubmit={confirmarEntrega} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div><h3 id="delivery-cobro-title" className="text-xl font-black">Confirmar entrega · {pedidoParaFinalizar.numero_pedido}</h3><p className="mt-1 text-sm text-slate-600">Total a cobrar al cliente: <b>{importe(pedidoParaFinalizar.total)}</b></p></div><label className="block text-sm font-bold text-slate-700">Efectivo que te entregó el cliente<input type="number" required min={Number(pedidoParaFinalizar.total || 0)} step="1" autoFocus value={montoEfectivo} onChange={(event) => setMontoEfectivo(event.target.value)} placeholder="Ej.: 100000" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-3 text-lg"/></label><div className="rounded-xl bg-emerald-50 p-4 text-emerald-950"><span className="text-sm font-semibold">Vuelto para el cliente</span><strong className="mt-1 block text-2xl">{importe(Math.max(0, (Number(montoEfectivo) || 0) - Number(pedidoParaFinalizar.total || 0)))}</strong></div><p className="text-xs text-slate-500">Al confirmar, el pedido quedará entregado y el efectivo/vuelto se guardará para que el negocio lo facture desde el POS.</p><div className="flex justify-end gap-2"><button type="button" disabled={guardandoId === pedidoParaFinalizar.id} onClick={() => setPedidoParaFinalizar(null)} className="rounded-lg border px-4 py-2 text-sm font-bold">Volver</button><button type="submit" disabled={guardandoId === pedidoParaFinalizar.id || !montoEfectivo || Number(montoEfectivo) < Number(pedidoParaFinalizar.total || 0)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{guardandoId === pedidoParaFinalizar.id ? 'Guardando…' : 'Confirmar entrega y cobro'}</button></div></form></div>}
  </div>;
}
