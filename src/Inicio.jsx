import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from './supabaseClient';
import FiltroFecha from './FiltroFecha';
import { useEmpresaInfo } from './utils/useEmpresa';
import { useSucursalActiva } from './utils/SucursalContext';
import { registrarPagoCliente } from './utils/registrarPagoCliente';
import {
  ShoppingCart, TrendingUp, FileWarning, MinusCircle, Package,
  AlertTriangle, Handshake, LineChart, PieChart as PieChartIcon,
  BarChart3, Trophy, Lightbulb, CalendarRange, Wallet, Boxes,
  Clock, Receipt,
  Menu, Bell, Search, Store, RefreshCw, CheckSquare, ChevronLeft, ChevronRight, Plus, CalendarDays,
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, CartesianGrid,
} from 'recharts';
import { useLanguage } from './LanguageContext';
import { useNotificacion } from './NotificacionContext';

const formatCurrency = (value) => `Gs ${Math.round(Number(value) || 0).toLocaleString('es-PY')}`;

const CountUpCurrency = ({ value }) => {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [displayValue, setDisplayValue] = useState(0);
  const displayValueRef = useRef(0);

  useEffect(() => {
    const from = displayValueRef.current;
    const inicio = performance.now();
    const duracion = 850;
    const movimientoReducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let frameId;

    if (movimientoReducido || from === target) {
      displayValueRef.current = target;
      setDisplayValue(target);
      return undefined;
    }

    const animar = (ahora) => {
      const avance = Math.min((ahora - inicio) / duracion, 1);
      const suavizado = 1 - Math.pow(1 - avance, 3);
      const actual = from + (target - from) * suavizado;
      displayValueRef.current = actual;
      setDisplayValue(avance === 1 ? target : actual);
      if (avance < 1) frameId = window.requestAnimationFrame(animar);
    };

    frameId = window.requestAnimationFrame(animar);
    return () => window.cancelAnimationFrame(frameId);
  }, [target]);

  return <span aria-live="off">{formatCurrency(displayValue)}</span>;
};

const CardKpi = ({ icon: Icon, gradient, label, value, sublabel, trend, compact = false, vsPreviousPeriod }) => (
  <div className={`${compact ? 'min-h-[72px] p-4' : 'min-h-[112px] lg:min-h-[132px] p-5 lg:p-6'} bg-white rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4`}>
    <div className={`bg-gradient-to-br ${gradient} ${compact ? 'p-3' : 'p-3.5'} rounded-2xl text-white shadow-md`}>
      <Icon size={24} strokeWidth={2.2} />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">{label}</p>
      <h3 className={`${compact ? 'text-xl' : 'text-xl lg:text-2xl'} font-black text-gray-800 tracking-tight`}><CountUpCurrency value={value} /></h3>
      {!compact && trend !== undefined && trend !== null ? (
        <p className={`text-xs font-bold flex items-center gap-1 ${trend < 0 ? 'text-red-500' : 'text-green-500'}`}>
          {trend < 0 ? '↓' : '↑'} {Math.abs(trend).toFixed(1)}% <span className="text-gray-400 font-normal">{vsPreviousPeriod}</span>
        </p>
      ) : !compact && sublabel && <p className="text-xs text-gray-400">{sublabel}</p>}
    </div>
    {compact && trend !== undefined && trend !== null && (
      <p className={`shrink-0 text-right text-xs font-bold ${trend < 0 ? 'text-red-500' : 'text-green-500'}`}>
        {trend < 0 ? '↓' : '↑'} {Math.abs(trend).toFixed(1)}% <span className="font-normal text-gray-400">{vsPreviousPeriod}</span>
      </p>
    )}
  </div>
);

const getNumericValue = (row, keys) => {
  for (const key of keys) {
    const value = row?.[key];
    if (value === null || value === undefined || value === '') continue;
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
};

const getTextValue = (row, keys, fallback = '—') => {
  for (const key of keys) {
    const value = row?.[key];
    if (value !== null && value !== undefined && value !== '') return value;
  }
  return fallback;
};

const toDate = (value) => {
  // Las columnas tipo DATE llegan como YYYY-MM-DD. JavaScript las interpreta
  // como UTC y en Paraguay caen en el día local anterior; conservar el día calendario.
  const soloFecha = typeof value === 'string'
    && /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value);
  const date = soloFecha
    ? new Date(Number(soloFecha[1]), Number(soloFecha[2]) - 1, Number(soloFecha[3]))
    : value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const COLORS = ['#3b82f6', '#f59e0b', '#ef4444', '#10b981', '#8b5cf6'];

const Inicio = ({ perfilUsuario, accionInicial }) => {
    const { t, locale } = useLanguage();
  const { notificar } = useNotificacion();
  const { id: empresaId, nombre: nombreDelNegocio } = useEmpresaInfo();
  // Sucursal elegida en el selector global del header (compartida con toda la app)
  const { sucursalActiva: filtroUbicacion } = useSucursalActiva();
  const [ventas, setVentas] = useState([]);
  const [gastos, setGastos] = useState([]);
  const [compras, setCompras] = useState([]);
  const [productos, setProductos] = useState([]);
  const [detalleVentas, setDetalleVentas] = useState([]);
  const [hayDetalleVentas, setHayDetalleVentas] = useState(true);
  const [hayCaducidad, setHayCaducidad] = useState(true);
  const [cajasAbiertas, setCajasAbiertas] = useState([]);
  const [errorConsultaCajas, setErrorConsultaCajas] = useState(false);
  const [ubicacionesMapa, setUbicacionesMapa] = useState({});

  const [tabActiva, setTabActiva] = useState('cobrar');
  const [mostrarCalendario, setMostrarCalendario] = useState(false);
  const [mesCalendario, setMesCalendario] = useState(new Date(2026, 8, 1));
  const [fechaSeleccionadaCalendario, setFechaSeleccionadaCalendario] = useState(new Date().toISOString().slice(0, 10));
  const [mostrarModalTarea, setMostrarModalTarea] = useState(false);
  const [nuevaTarea, setNuevaTarea] = useState({
    titulo: '',
    fecha: new Date().toISOString().slice(0, 10),
    prioridad: 'media',
    detalle: '',
  });
  const [tareasPendientes, setTareasPendientes] = useState([]);
  const [otPendientes, setOtPendientes] = useState([]);
  const [solicitudesPendientes, setSolicitudesPendientes] = useState([]);
  const [mostrarRecordatorios, setMostrarRecordatorios] = useState(false);
  const [pagoActivo, setPagoActivo] = useState(null);

  // === FILTRO DE FECHA — arranca en "Hoy" por defecto ===
  const [rango, setRango] = useState(() => {
    const hoy = new Date();
    const inicioHoy = new Date(hoy); inicioHoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(hoy); finHoy.setHours(23, 59, 59, 999);
    return { desde: inicioHoy, hasta: finHoy, label: 'Hoy' };
  });

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // ==========================================================
  // MODAL "Monto total pagado o pago parcial"
  // Clon funcional de app.micdepos.com/home (tabla Deudas por Cobrar)
  // ==========================================================
  const [deudaPagar, setDeudaPagar] = useState(null);
  const [metodoPagoInicio, setMetodoPagoInicio] = useState('Efectivo');
  const [fechaPagoInicio, setFechaPagoInicio] = useState('');
  const [cantidadPagoInicio, setCantidadPagoInicio] = useState('');
  const [cuentaPagoInicio, setCuentaPagoInicio] = useState('Ninguna');
  const [notaPagoInicio, setNotaPagoInicio] = useState('');
  const [documentoPagoInicio, setDocumentoPagoInicio] = useState(null);
  const [nombreDocumentoPagoInicio, setNombreDocumentoPagoInicio] = useState('');
  const [subiendoDocumentoInicio, setSubiendoDocumentoInicio] = useState(false);
  const [guardandoPagoInicio, setGuardandoPagoInicio] = useState(false);

  const abrirModalPagoInicio = (deuda) => {
    setDeudaPagar(deuda);
    setMetodoPagoInicio('Efectivo');
    setFechaPagoInicio(new Date().toISOString().slice(0, 10));
    setCantidadPagoInicio(String(deuda.monto));
    setCuentaPagoInicio('Ninguna');
    setNotaPagoInicio('');
    setDocumentoPagoInicio(null);
    setNombreDocumentoPagoInicio('');
  };

  const abrirModalAgregarTarea = () => {
    setMostrarModalTarea(true);
    setNuevaTarea({
      titulo: '',
      fecha: new Date().toISOString().slice(0, 10),
      prioridad: 'media',
      detalle: '',
    });
  };

  useEffect(() => {
    if (!accionInicial?.tipo) return;
    if (accionInicial.tipo === 'calendario') setMostrarCalendario(true);
    if (accionInicial.tipo === 'tarea') {
      setMostrarCalendario(true);
      abrirModalAgregarTarea();
    }
    if (accionInicial.tipo === 'solicitudes') setMostrarRecordatorios(true);
  }, [accionInicial?.id]);

  const cargarTareas = async () => {
    if (!empresaId) return;
    const { data, error } = await supabase
      .from('tareas')
      .select('*')
      .eq('empresa_id', empresaId)
      .order('fecha', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error al cargar tareas:', error);
      return;
    }

    setTareasPendientes(data || []);
  };

  const cargarRecordatorios = async () => {
    if (!empresaId) return;
    try {
      const hoy = new Date().toISOString().slice(0, 10);

      // Cargar tareas de hoy
      const { data: tareasHoy } = await supabase
        .from('tareas')
        .select('*')
        .eq('empresa_id', empresaId)
        .eq('fecha', hoy)
        .eq('completada', false)
        .order('prioridad', { ascending: false });

      // Cargar OT pendientes (sin completar)
      const { data: otsData, error: otError } = await supabase
        .from('ordenes_trabajo')
        .select('*')
        .eq('empresa_id', empresaId)
        .neq('estado', 'Completada')
        .neq('estado', 'Cerrada')
        .order('id', { ascending: false })
        .limit(5);

      if (!otError) setOtPendientes(otsData || []);

      // Cargar pagos vencidos (saldo pendiente > 0 y fecha vencimiento pasada)
      const { data: pagosData } = await supabase
        .from('ventas')
        .select('id, cliente, total, saldo_pendiente, fecha, estado_pago')
        .eq('empresa_id', empresaId)
        .gt('saldo_pendiente', 0)
        .lte('fecha', hoy)
        .order('fecha', { ascending: true })
        .limit(5);

      setSolicitudesPendientes(pagosData || []);
      
      // Agregar tareas de hoy a las solicitudes para mostrarlas juntas
      if (tareasHoy && tareasHoy.length > 0) {
        setSolicitudesPendientes((prev) => [
          ...tareasHoy.map(t => ({ ...t, tipo: 'tarea' })),
          ...(pagosData || [])
        ]);
      }
    } catch (error) {
      console.error('Error al cargar recordatorios:', error);
    }
  };

  const guardarTarea = async () => {
    const titulo = nuevaTarea.titulo.trim();
    if (!titulo) {
      notificar.info('Escribí un título para la tarea.');
      return;
    }

    if (!empresaId) {
      notificar.info('Primero seleccioná una empresa activa para guardar la tarea.');
      return;
    }

    const payload = {
      empresa_id: empresaId,
      usuario_id: perfilUsuario?.id || null,
      titulo,
      fecha: nuevaTarea.fecha || new Date().toISOString().slice(0, 10),
      prioridad: nuevaTarea.prioridad || 'media',
      detalle: nuevaTarea.detalle.trim(),
      completada: false,
    };

    const { data, error } = await supabase
      .from('tareas')
      .insert([payload])
      .select()
      .single();

    if (error) {
      console.error('Error al guardar tarea:', error);
      notificar.error('No se pudo guardar la tarea en Supabase. Revisa la tabla tareas.');
      return;
    }

    const tareaGuardada = data || {
      ...payload,
      id: Date.now(),
      created_at: new Date().toISOString(),
    };

    setTareasPendientes((prev) => [tareaGuardada, ...prev]);
    setFechaSeleccionadaCalendario(tareaGuardada.fecha);
    setMostrarCalendario(true);
    setMostrarModalTarea(false);
    setNuevaTarea({
      titulo: '',
      fecha: new Date().toISOString().slice(0, 10),
      prioridad: 'media',
      detalle: '',
    });
    notificar.exito(`✅ Tarea "${titulo}" agregada correctamente`);
    setTimeout(() => {
      notificar.info(`📋 Total de tareas pendientes: ${tareasPendientes.length + 1}`);
    }, 500);
  };

  const alternarTarea = async (id, completada) => {
    const { error } = await supabase
      .from('tareas')
      .update({ completada: !completada })
      .eq('id', id);

    if (error) {
      console.error('Error al actualizar tarea:', error);
      alert('No se pudo actualizar el estado de la tarea.');
      return;
    }

    setTareasPendientes((prev) => prev.map((t) => (
      t.id === id ? { ...t, completada: !completada } : t
    )));
  };

  const manejarDocumentoPagoInicio = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return alert('El archivo supera los 5MB.');
    setSubiendoDocumentoInicio(true);
    try {
      const extension = file.name.split('.').pop();
      const nombreArchivo = `${crypto.randomUUID()}.${extension}`;
      const { error: errorSubida } = await supabase.storage.from('comprobantes-pago').upload(nombreArchivo, file);
      if (errorSubida) throw errorSubida;
      const { data: urlData } = supabase.storage.from('comprobantes-pago').getPublicUrl(nombreArchivo);
      setDocumentoPagoInicio(urlData.publicUrl);
      setNombreDocumentoPagoInicio(file.name);
    } catch (error) {
      alert('Error al subir el documento: ' + error.message + '\n\n¿Ya creaste el bucket "comprobantes-pago" en Supabase Storage?');
    } finally {
      setSubiendoDocumentoInicio(false);
    }
  };

  const confirmarPagoInicio = async () => {
    if (!deudaPagar) return;
    const monto = parseFloat(cantidadPagoInicio);
    if (!monto || monto <= 0) return alert('Ingresá un monto válido.');
    if (monto > deudaPagar.monto) {
      if (!window.confirm(`El monto ingresado (${formatCurrency(monto)}) es mayor a la deuda pendiente (${formatCurrency(deudaPagar.monto)}). ¿Igual querés continuar? Se dejará el saldo en 0.`)) {
        return;
      }
    }
    setGuardandoPagoInicio(true);
    try {
      let qCliente = supabase.from('clientes').select('id').eq('nombre', deudaPagar.cliente);
      if (empresaId) qCliente = qCliente.eq('empresa_id', empresaId);
      const { data: clienteEncontrado, error: errorCliente } = await qCliente.maybeSingle();
      if (errorCliente) throw errorCliente;

      const resultado = await registrarPagoCliente({
        empresaId,
        clienteId: clienteEncontrado?.id || null,
        ventaId: deudaPagar.id,
        monto,
        metodoPago: metodoPagoInicio,
        nota: notaPagoInicio,
        fecha: fechaPagoInicio ? new Date(fechaPagoInicio).toISOString() : new Date().toISOString(),
        cuentaPago: cuentaPagoInicio !== 'Ninguna' ? cuentaPagoInicio : null,
        documentoUrl: documentoPagoInicio,
      });
      const nuevoSaldo = Math.max(0, Number(deudaPagar.monto || 0) - Number(resultado?.monto_aplicado || 0));
      const nuevoEstado = nuevoSaldo <= 0 ? 'Pagado' : 'Pago Parcial';
      if (Number(resultado?.monto_sin_aplicar) > 0) {
        alert(`Pago aplicado a esta factura. ${formatCurrency(resultado.monto_sin_aplicar)} quedaron como crédito sin aplicar.`);
      }

      // Reflejamos el cambio al instante en pantalla, sin esperar una recarga completa.
      setVentas((prev) => prev.map((v) => (
        v.id === deudaPagar.id ? { ...v, saldo_pendiente: nuevoSaldo, estado_pago: nuevoEstado } : v
      )));

      setDeudaPagar(null);
    } catch (error) {
      alert('Error al registrar el pago: ' + error.message);
    } finally {
      setGuardandoPagoInicio(false);
    }
  };

  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const fechaHoy = new Date().toLocaleDateString('es-PY', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  useEffect(() => {
    let isMounted = true;
    let timerFinCarga;
    const inicioCarga = Date.now();
    const cargarDatos = async () => {
      if (!empresaId) return;
      setCargando(true);
      setError(null);
      try {
        let qVentas = supabase.from('ventas').select('id, cliente, cliente_nombre, total, estado_pago, monto_pagado, saldo_pendiente, articulos, nota_venta, fecha, caja_id, metodo_pago').eq('empresa_id', empresaId);
        let qGastos = supabase.from('gastos').select('id, monto, fecha, ubicacion_id, caja_id').eq('empresa_id', empresaId);
        let qCompras = supabase.from('compras').select('id, proveedor_nombre, nro_factura, total, saldo_pendiente, fecha').eq('empresa_id', empresaId);
        if (filtroUbicacion) {
          qVentas = qVentas.eq('ubicacion_id', filtroUbicacion);
          qCompras = qCompras.eq('ubicacion_id', filtroUbicacion);
        }
        let qCajas = supabase.from('caja_registros').select('*').eq('empresa_id', empresaId).eq('estado', 'Abierta');
        if (filtroUbicacion) qCajas = qCajas.eq('ubicacion_id', filtroUbicacion);
        const [rv, rg, rc, rp, rd, rcajas, rubic] = await Promise.all([
          qVentas,
          qGastos,
          qCompras,
          supabase.from('productos').select('id, nombre, sku, codigo, stock_actual, alerta_stock_bajo, administra_stock, activo, fecha_vencimiento, ubicacion').eq('empresa_id', empresaId),
          supabase.from('detalle_ventas').select('venta_id, nombre_producto, cantidad, precio_unitario, subtotal').eq('empresa_id', empresaId),
          qCajas.select('id, estado, fecha_apertura, ubicacion_id, usuario'),
          supabase.from('ubicaciones_comerciales').select('id, nombre').eq('empresa_id', empresaId),
        ]);
        if (!isMounted) return;

        setVentas(rv.data || []);
        setGastos(rg.data || []);
        setCompras(rc.data || []);
        setProductos(rp.data || []);
        setDetalleVentas(rd.data || []);
        if (rcajas.error) {
          console.error('Error al consultar las cajas abiertas del panel:', rcajas.error);
          setErrorConsultaCajas(true);
        } else {
          setErrorConsultaCajas(false);
          setCajasAbiertas(rcajas.data || []);
        }
        setUbicacionesMapa(Object.fromEntries((rubic.data || []).map((u) => [u.id, u.nombre])));
        if (rd.error) setHayDetalleVentas(false);
        setHayCaducidad((rp.data || []).some((p) => p.fecha_vencimiento));
      } catch (err) {
        console.error(err);
        if (isMounted) setError('No se pudieron cargar los datos desde Supabase.');
      } finally {
        const esperaRestante = Math.max(0, 1200 - (Date.now() - inicioCarga));
        timerFinCarga = window.setTimeout(() => {
          if (isMounted) setCargando(false);
        }, esperaRestante);
      }
    };
    cargarDatos();
    return () => {
      isMounted = false;
      window.clearTimeout(timerFinCarga);
    };
  }, [empresaId, filtroUbicacion]);

  useEffect(() => {
    if (!empresaId) return;
    cargarTareas();
    cargarRecordatorios();
  }, [empresaId]);

  // === CAJAS ABIERTAS EN VIVO: se actualiza sola cada 20s, sin recargar todo ===
  // Así, si otro cajero cierra su caja desde otra máquina, desaparece de acá
  // sin que este usuario tenga que recargar la página.
  useEffect(() => {
    if (!empresaId) return;
    let cancelado = false;

    const actualizarCajasEnVivo = async () => {
      let q = supabase.from('caja_registros').select('id, estado, fecha_apertura, ubicacion_id, usuario').eq('empresa_id', empresaId).eq('estado', 'Abierta');
      if (filtroUbicacion) q = q.eq('ubicacion_id', filtroUbicacion);
      const { data: cajas, error: errorCajas } = await q;
      if (cancelado) return;
      if (errorCajas) {
        console.error('Error al actualizar cajas abiertas en vivo:', errorCajas);
        setErrorConsultaCajas(true);
        return;
      }
      setErrorConsultaCajas(false);
      setCajasAbiertas(cajas || []);

      // Traemos también las ventas de esas cajas puntuales, para que
      // Ventas/Efectivo/Tarjeta/Transacc. de cada tarjeta estén al día.
      if (cajas && cajas.length > 0) {
        const { data: ventasDeCajas } = await supabase
          .from('ventas')
          .select('id, cliente, cliente_nombre, total, estado_pago, monto_pagado, saldo_pendiente, articulos, nota_venta, fecha, caja_id, metodo_pago')
          .in('caja_id', cajas.map((c) => c.id));
        if (cancelado || !ventasDeCajas) return;
        setVentas((prev) => {
          const idsCajasAbiertas = new Set(cajas.map((c) => c.id));
          const restoDeVentas = prev.filter((v) => !idsCajasAbiertas.has(v.caja_id));
          return [...restoDeVentas, ...ventasDeCajas];
        });
      }
    };

    actualizarCajasEnVivo(); // primera carga inmediata
    const intervalo = setInterval(actualizarCajasEnVivo, 20000); // y después, cada 20s

    return () => { cancelado = true; clearInterval(intervalo); };
  }, [empresaId, filtroUbicacion]);

  const dentroDelRango = (fecha) => {
    if (!rango.desde && !rango.hasta) return true;
    const f = toDate(fecha);
    if (!f) return false;
    if (rango.desde && f < rango.desde) return false;
    if (rango.hasta && f > rango.hasta) return false;
    return true;
  };

  const ventasF = useMemo(() => ventas.filter((v) => dentroDelRango(v.fecha)), [ventas, rango]);
  const gastosF = useMemo(() => gastos.filter((g) => {
    if (!dentroDelRango(g.fecha)) return false;
    if (!filtroUbicacion) return true;
    // Compatibilidad con gastos antiguos que no guardaban ubicacion_id.
    return !g.ubicacion_id || g.ubicacion_id === filtroUbicacion;
  }), [gastos, rango, filtroUbicacion]);
  const comprasF = useMemo(() => compras.filter((c) => dentroDelRango(c.fecha)), [compras, rango]);

  // === TOTALES DEL PERÍODO ===
  const totalVentas = ventasF.reduce((a, v) => a + getNumericValue(v, ['total', 'monto', 'valor']), 0);
  const totalGastos = gastosF.reduce((a, g) => a + getNumericValue(g, ['monto', 'total']), 0);
  const totalCompras = comprasF.reduce((a, c) => a + getNumericValue(c, ['total', 'total_compra']), 0);
  const neto = totalVentas - totalCompras - totalGastos;

  const ventasSemana = useMemo(() => {
    return ventasF.reduce((total, venta) => total + getNumericValue(venta, ['total', 'monto', 'valor']), 0);
  }, [ventasF]);

  const ventasMes = useMemo(() => {
    if (!rango.desde || !rango.hasta) return ventasSemana;
    const dias = Math.max(1, Math.ceil((rango.hasta - rango.desde) / 86400000));
    return ventasSemana / dias;
  }, [rango, ventasSemana]);

  // === SALDOS DEL PERÍODO PARA DEUDAS ASOCIADAS ===
  const deudaCompras = comprasF.reduce((a, c) => a + getNumericValue(c, ['saldo_pendiente', 'saldo']), 0);
  const ventasConCredito = ventasF.filter((v) => getNumericValue(v, ['saldo_pendiente', 'saldo']) > 0);
  const deudaVentas = ventasConCredito.reduce((a, v) => a + getNumericValue(v, ['saldo_pendiente', 'saldo']), 0);

  // === VARIACIÓN vs período anterior de igual duración ===
  const variacionVsAnterior = useMemo(() => {
    if (!rango.desde || !rango.hasta) return null;
    const duracion = rango.hasta.getTime() - rango.desde.getTime();
    const finAnterior = new Date(rango.desde.getTime() - 1);
    const inicioAnterior = new Date(finAnterior.getTime() - duracion);
    const ventasAnterior = ventas.reduce((a, v) => {
      const f = toDate(v.fecha);
      if (!f || f < inicioAnterior || f > finAnterior) return a;
      return a + getNumericValue(v, ['total', 'monto', 'valor']);
    }, 0);
    if (!ventasAnterior) return null;
    return ((totalVentas - ventasAnterior) / ventasAnterior) * 100;
  }, [rango, ventas, totalVentas]);

  // === GRÁFICO: VENTAS DEL PERÍODO SELECCIONADO, POR DÍA ===
  const datosUltimos30Dias = useMemo(() => {
    const hasta = rango.hasta ? new Date(rango.hasta) : new Date();
    let desde = rango.desde ? new Date(rango.desde) : new Date(hasta);
    if (!rango.desde) desde.setDate(hasta.getDate() - 29);
    desde.setHours(0, 0, 0, 0);
    hasta.setHours(23, 59, 59, 999);
    const dias = Math.min(366, Math.max(1, Math.ceil((hasta - desde) / 86400000)));
    const mapa = {};
    const orden = [];
    for (let i = 0; i < dias; i++) {
      const d = new Date(desde); d.setDate(d.getDate() + i);
      const key = d.toLocaleDateString(locale, { day: '2-digit', month: 'short' });
      mapa[key] = 0;
      orden.push(key);
    }
    ventasF.forEach((v) => {
      const f = toDate(v.fecha);
      if (!f || f < desde || f > hasta) return;
      const key = f.toLocaleDateString(locale, { day: '2-digit', month: 'short' });
      if (mapa[key] !== undefined) mapa[key] += getNumericValue(v, ['total', 'monto', 'valor']);
    });
    return orden.map((name) => ({ name, total: mapa[name] }));
  }, [ventasF, rango, locale]);

  // === PIE: COMPOSICIÓN DE PAGOS DEL PERÍODO SELECCIONADO ===
  const datosComposicionPagos = useMemo(() => {
    const acumulado = {};
    ventasF.forEach((venta) => {
      const metodoOriginal = String(venta.metodo_pago || 'Efectivo').trim();
      const metodoNormalizado = metodoOriginal.toLowerCase();
      const metodo = metodoNormalizado.includes('efect')
        ? 'Efectivo'
        : metodoNormalizado.includes('transfer')
          ? 'Transferencia'
          : metodoNormalizado.includes('tarjet')
            ? 'Tarjeta'
            : metodoOriginal || 'Sin método';
      acumulado[metodo] = (acumulado[metodo] || 0) + getNumericValue(venta, ['total', 'monto', 'valor']);
    });
    return Object.entries(acumulado)
      .map(([name, value]) => ({ name, value }))
      .filter((dato) => dato.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [ventasF]);
  const totalComposicionPagos = datosComposicionPagos.reduce((total, dato) => total + dato.value, 0);

  // === BARRAS: VENTAS VS COMPRAS VS GASTOS DEL PERÍODO ===
  const datos6meses = useMemo(() => {
    const hasta = rango.hasta ? new Date(rango.hasta) : new Date();
    const desde = rango.desde ? new Date(rango.desde) : new Date(hasta.getFullYear(), hasta.getMonth() - 5, 1);
    desde.setDate(1);
    desde.setHours(0, 0, 0, 0);
    const mapa = {};
    const meses = [];
    const cursor = new Date(desde);
    while (cursor <= hasta && meses.length < 24) {
      const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
      mapa[key] = {
        name: `${MESES_CORTOS[cursor.getMonth()]} ${cursor.getFullYear()}`,
        Ventas: 0,
        Compras: 0,
        Gastos: 0,
      };
      meses.push(key);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    const acumular = (lista, campo, keys) => {
      lista.forEach((item) => {
        const f = toDate(item.fecha);
        if (!f) return;
        const key = `${f.getFullYear()}-${f.getMonth()}`;
        if (mapa[key]) mapa[key][campo] += getNumericValue(item, keys);
      });
    };
    acumular(ventasF, 'Ventas', ['total', 'monto', 'valor']);
    acumular(comprasF, 'Compras', ['total', 'total_compra']);
    acumular(gastosF, 'Gastos', ['monto', 'total']);
    return meses.map((key) => mapa[key]);
  }, [ventasF, comprasF, gastosF, rango]);

  // === BARRAS: VENTAS POR MES DEL PERÍODO ===
  const datosAnioFiscal = useMemo(() => {
    const hasta = rango.hasta ? new Date(rango.hasta) : new Date();
    const desde = rango.desde ? new Date(rango.desde) : new Date(hasta.getFullYear(), 0, 1);
    desde.setDate(1);
    desde.setHours(0, 0, 0, 0);
    const mapa = {};
    const meses = [];
    const cursor = new Date(desde);
    while (cursor <= hasta && meses.length < 24) {
      const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
      mapa[key] = { name: `${MESES_CORTOS[cursor.getMonth()]} ${cursor.getFullYear()}`, total: 0 };
      meses.push(key);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    ventasF.forEach((v) => {
      const f = toDate(v.fecha);
      if (!f) return;
      const key = `${f.getFullYear()}-${f.getMonth()}`;
      if (mapa[key]) mapa[key].total += getNumericValue(v, ['total', 'monto', 'valor']);
    });
    return meses.map((key) => mapa[key]);
  }, [ventasF, rango]);

  // === TOP 5 PRODUCTOS POR IMPORTE VENDIDO (del período elegido) ===
  const idsVentasF = new Set(ventasF.map((v) => v.id));
  const detalleF = detalleVentas.filter((d) => idsVentasF.has(d.venta_id));
  const topProductos = useMemo(() => {
    const acum = {};
    detalleF.forEach((d) => {
      const nombre = getTextValue(d, ['nombre_producto'], 'Producto');
      const cantidad = getNumericValue(d, ['cantidad']);
      const subtotal = d.subtotal != null
        ? Number(d.subtotal)
        : getNumericValue(d, ['precio_unitario']) * cantidad;
      acum[nombre] = (acum[nombre] || 0) + (Number.isFinite(subtotal) ? subtotal : 0);
    });
    return Object.entries(acum)
      .map(([nombre, total]) => ({ nombre, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [detalleF]);

  // === CAJAS ABIERTAS: ventas/efectivo/tarjeta/transacciones de cada una ===
  const cajasAbiertasConDatos = useMemo(() => {
    const formatDuracion = (fechaApertura) => {
      // Forzar que se trate como UTC si no tiene la Z al final
      const apStr = fechaApertura?.endsWith('Z') ? fechaApertura : `${fechaApertura}Z`;
      const ap = new Date(apStr);
      if (isNaN(ap.getTime())) return '';
      const ms = Date.now() - ap.getTime();
      const horas = Math.floor(Math.abs(ms) / 3600000);
      const minutos = Math.floor((Math.abs(ms) % 3600000) / 60000);
      const hora = ap.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
      return `Abierta hace ${horas}h ${minutos}min (desde ${hora})`;
    };
    return [...cajasAbiertas]
      .sort((a, b) => {
        const aperturaA = Date.parse(a.fecha_apertura || '');
        const aperturaB = Date.parse(b.fecha_apertura || '');
        if (!Number.isFinite(aperturaA) || !Number.isFinite(aperturaB)) return 0;
        return aperturaA - aperturaB;
      })
      .map((caja) => {
      const ventasDeCaja = ventasF.filter((v) => v.caja_id === caja.id);
      const totalVentasCaja = ventasDeCaja.reduce((a, v) => a + getNumericValue(v, ['total', 'monto', 'valor']), 0);
      const totalEfectivo = ventasDeCaja.filter((v) => (v.metodo_pago || '').toLowerCase() === 'efectivo').reduce((a, v) => a + getNumericValue(v, ['total']), 0);
      const totalTarjeta = ventasDeCaja.filter((v) => (v.metodo_pago || '').toLowerCase() === 'tarjeta').reduce((a, v) => a + getNumericValue(v, ['total']), 0);
      return {
        ...caja,
        usuarioMostrado: caja.usuario || 'Sin usuario registrado',
        ubicacionNombre: ubicacionesMapa[caja.ubicacion_id] || nombreDelNegocio || '—',
        duracion: formatDuracion(caja.fecha_apertura),
        totalVentasCaja,
        totalEfectivo,
        totalTarjeta,
        transacciones: ventasDeCaja.length,
      };
    });
  }, [cajasAbiertas, ventasF, ubicacionesMapa, nombreDelNegocio, locale]);

  const forzarCierreCaja = async (idCaja) => {
    if (!window.confirm("¿Estás seguro de forzar el cierre de esta caja? (Usar solo si quedó atascada)")) return;
    try {
      const { error } = await supabase.from('caja_registros').update({ estado: 'Cerrada', nota_cierre: 'Cierre forzado desde Inicio' }).eq('id', idCaja);
      if (error) throw error;
      setCajasAbiertas(prev => prev.filter(c => c.id !== idCaja));
      alert("Caja cerrada correctamente.");
    } catch (err) {
      alert("Error al cerrar la caja: " + err.message);
    }
  };

  // === DEUDAS POR COBRAR / PAGAR / STOCK BAJO (estado actual) ===
  const deudasCobrar = ventasConCredito
    .map((v) => ({
      id: v.id,
      cliente: getTextValue(v, ['cliente', 'cliente_nombre'], 'Cliente Ocasional'),
      factura: getTextValue(v, ['id', 'nro_factura']),
      monto: getNumericValue(v, ['saldo_pendiente', 'saldo']),
      total: getNumericValue(v, ['total']),
      nota: getTextValue(v, ['nota_venta'], ''),
    }))
    .sort((a, b) => b.monto - a.monto)
    .slice(0, 10);

  const deudasPagar = comprasF
    .filter((c) => getNumericValue(c, ['saldo_pendiente', 'saldo']) > 0)
    .map((c) => ({
      proveedor: getTextValue(c, ['proveedor_nombre', 'proveedor'], 'Proveedor'),
      factura: getTextValue(c, ['nro_factura', 'id']),
      monto: getNumericValue(c, ['saldo_pendiente', 'saldo']),
    }))
    .sort((a, b) => b.monto - a.monto)
    .slice(0, 10);

  const stockBajo = productos
    .filter((p) => {
      if (p.activo === false || p.administra_stock === false || p.stock_actual === null || p.stock_actual === undefined || p.stock_actual === '') return false;
      const stock = Number(p.stock_actual);
      const umbral = p.alerta_stock_bajo === null || p.alerta_stock_bajo === undefined || p.alerta_stock_bajo === ''
        ? 5 : Number(p.alerta_stock_bajo);
      return Number.isFinite(stock) && Number.isFinite(umbral) && stock <= umbral;
    })
    .map((p) => ({
      nombre: getTextValue(p, ['nombre'], 'Producto'),
      sku: getTextValue(p, ['sku', 'codigo'], '—'),
      stock: getNumericValue(p, ['stock_actual', 'stock']),
    }))
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 15);

  // === ALERTA DE CADUCIDAD ===
  const alertaCaducidad = useMemo(() => {
    if (!hayCaducidad) return [];
    const en90dias = new Date(); en90dias.setDate(en90dias.getDate() + 90);
    return productos
      .filter((p) => p.fecha_vencimiento && toDate(p.fecha_vencimiento) && toDate(p.fecha_vencimiento) <= en90dias)
      .map((p) => ({
        nombre: getTextValue(p, ['nombre'], 'Producto'),
        ubicacion: getTextValue(p, ['ubicacion'], perfilUsuario?.empresas?.nombre || 'Mi Negocio'),
        stock: getNumericValue(p, ['stock_actual', 'stock']),
        expira: p.fecha_vencimiento,
      }))
      .sort((a, b) => new Date(a.expira) - new Date(b.expira))
      .slice(0, 25);
  }, [productos, hayCaducidad]);

  // === ÓRDENES DE VENTA (pedidos pendientes) ===
  const ordenesVenta = ventasF
    .filter((v) => getTextValue(v, ['estado_pago'], '') === 'Pendiente')
    .map((v) => ({
      fecha: v.fecha,
      cliente: getTextValue(v, ['cliente', 'cliente_nombre'], 'Cliente Ocasional'),
      estado: getTextValue(v, ['estado_pago'], '—'),
      cantidad: getNumericValue(v, ['articulos']),
    }))
    .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  // === RECOMENDACIONES ===
  const recomendaciones = useMemo(() => {
    const lista = [];
    if (variacionVsAnterior !== null && variacionVsAnterior > 0) {
      lista.push({ tipo: 'ok', titulo: '¡Ventas en alza!', texto: `Tus ventas de este período superan al anterior en ${variacionVsAnterior.toFixed(1)}%.` });
    } else if (variacionVsAnterior !== null && variacionVsAnterior < 0) {
      lista.push({ tipo: 'warn', titulo: 'Ventas en baja', texto: `Tus ventas de este período bajaron ${Math.abs(variacionVsAnterior).toFixed(1)}% respecto al anterior.` });
    }
    if (totalGastos === 0) {
      lista.push({ tipo: 'info', titulo: 'Sin gastos registrados este mes', texto: 'Registrá gastos (alquiler, servicios, sueldos) para conocer tu ganancia neta real.' });
    }
    if (stockBajo.length > 0) {
      lista.push({ tipo: 'danger', titulo: `${stockBajo.length} producto(s) con stock bajo`, texto: 'Revisá inventario y realizá pedidos a proveedores para evitar faltantes.' });
    }
    if (deudasCobrar.length > 0) {
      lista.push({ tipo: 'warn', titulo: `${deudasCobrar.length} factura(s) pendientes de cobro`, texto: 'Realizá el seguimiento de cobros para mejorar tu flujo de caja.' });
    }
    return lista;
  }, [variacionVsAnterior, totalGastos, stockBajo, deudasCobrar]);

  const iconoRecomendacion = (tipo) => ({ ok: '✅', warn: '⚠️', danger: '🛑', info: 'ℹ️' }[tipo] || 'ℹ️');
  const colorRecomendacion = (tipo) => ({
    ok: 'bg-green-50 border-green-100 text-green-700',
    warn: 'bg-orange-50 border-orange-100 text-orange-700',
    danger: 'bg-red-50 border-red-100 text-red-700',
    info: 'bg-blue-50 border-blue-100 text-blue-700',
  }[tipo] || 'bg-gray-50 border-gray-100 text-gray-700');

  if (cargando) {
    const tarjetasPrincipales = [
      { icon: ShoppingCart, gradient: 'from-blue-500 to-blue-700', label: t('totalSales') },
      { icon: TrendingUp, gradient: 'from-teal-400 to-emerald-600', label: 'Neto' },
      { icon: FileWarning, gradient: 'from-orange-400 to-amber-600', label: t('billToPay') },
      { icon: MinusCircle, gradient: 'from-red-500 to-rose-600', label: t('expenses') },
    ];
    const barra = (clase) => <span aria-hidden="true" className={`gda-dashboard-skeleton block rounded-md ${clase}`} />;
    return (
      <div className="bg-[#f4f7fa] min-h-screen w-full" aria-busy="true" aria-label={t('loadingData')}>
        <div className="relative -mx-6 -mt-6 mb-0 min-h-[176px] overflow-hidden bg-[#1e3a5f] px-6 pb-6 pt-3 text-white">
          <div className="relative z-10 flex flex-col items-start gap-3">
            <div>
              <h1 className="text-2xl font-extrabold mb-1 break-words">{saludo}, {nombreDelNegocio || perfilUsuario?.empresas?.nombre || 'Mi negocio'} 👋</h1>
              <p className="text-slate-400 text-sm font-medium">{t('businessSummary')} — <span className="capitalize">{fechaHoy}</span></p>
            </div>
            <FiltroFecha value={rango} onChange={(nuevoRango) => setRango(nuevoRango)} />
          </div>
          <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full bg-sky-300/10 blur-3xl" />
        </div>

        <div role="status" className="relative z-10 -mt-12 mb-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4" aria-label={t('loadingData')}>
          {tarjetasPrincipales.map(({ icon: Icon, gradient, label }) => (
            <div key={label} className="min-h-[112px] lg:min-h-[132px] rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:p-6 flex items-center gap-4">
              <div className={`rounded-2xl bg-gradient-to-br ${gradient} p-3.5 text-white shadow-md`}><Icon size={24} strokeWidth={2.2} /></div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{label}</p>
                {barra('mt-2 h-7 w-32')}
                {barra('mt-2 h-3 w-24')}
              </div>
            </div>
          ))}
        </div>

        <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[Package, AlertTriangle, Handshake].map((Icon, index) => (
            <div key={index} className="flex min-h-[72px] items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="rounded-xl bg-slate-100 p-2.5 text-slate-400"><Icon size={20} strokeWidth={2.2} /></div>
              <div className="flex-1">{barra('h-3 w-28')}{barra('mt-2 h-5 w-36')}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((item) => (
            <div key={item} className="flex min-h-[72px] items-center justify-between rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="w-full">{barra('h-3 w-32')}{barra('mt-2 h-6 w-40')}</div>
              {barra('h-3 w-36')}
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (error) return <div className="p-10 text-center font-bold text-red-500">{error}</div>;

  const renderCalendarioPantalla = () => {
    const mesAnterior = () => setMesCalendario(new Date(mesCalendario.getFullYear(), mesCalendario.getMonth() - 1, 1));
    const mesSiguiente = () => setMesCalendario(new Date(mesCalendario.getFullYear(), mesCalendario.getMonth() + 1, 1));
    const nombreMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(mesCalendario);
    const primerDia = new Date(mesCalendario.getFullYear(), mesCalendario.getMonth(), 1);
    const ultimoDiaMes = new Date(mesCalendario.getFullYear(), mesCalendario.getMonth() + 1, 0);
    const primerDiaSemana = (primerDia.getDay() + 6) % 7;
    const diasMes = Array.from({ length: ultimoDiaMes.getDate() }, (_, i) => i + 1);
    const diasVacios = Array.from({ length: primerDiaSemana }, (_, i) => i);
    const diasTotales = [...diasVacios, ...diasMes];
    const semanas = [];
    while (diasTotales.length) semanas.push(diasTotales.splice(0, 7));
    const tareasDelDiaSeleccionado = tareasPendientes.filter((t) => t.fecha === fechaSeleccionadaCalendario);

    const fechaISO = (day) => new Date(mesCalendario.getFullYear(), mesCalendario.getMonth(), day).toISOString().slice(0, 10);

    return (
      <div className="min-h-screen bg-[#f5dfe6] text-slate-700">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white/70 px-5 py-4 backdrop-blur-sm">
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <button type="button" className="rounded-lg border border-slate-200 bg-white p-2 shadow-sm">←</button>
            <button type="button" className="rounded-lg border border-slate-200 bg-white p-2 shadow-sm">→</button>
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-medium text-slate-700 shadow-sm">Hoy</div>
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMostrarCalendario(false)} className="rounded-lg border border-slate-200 bg-white p-2 shadow-sm text-slate-600">✕</button>
          </div>
        </header>

        <div className="p-5">
          <div className="rounded-[18px] bg-white/70 p-5 shadow-[0_12px_24px_rgba(15,23,42,0.06)] border border-slate-200/80">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button type="button" onClick={abrirModalAgregarTarea} className="inline-flex items-center gap-2 rounded-xl bg-[#1fc6a3] px-4 py-2.5 font-bold text-white shadow-[0_10px_18px_rgba(31,198,163,0.3)] hover:brightness-105 transition-all">
                  <Plus size={16} />
                  Agregar a hacer
                </button>
              </div>

              {tareasPendientes.length > 0 && (
                <div className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                  {tareasPendientes.filter((t) => !t.completada).length} pendientes
                </div>
              )}
            </div>

            {tareasPendientes.length > 0 && (
              <div className="mb-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-slate-500">A hacer</h3>
                </div>
                <div className="space-y-2">
                  {tareasPendientes.map((tarea) => (
                    <div key={tarea.id} className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ${tarea.completada ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-700'}`}>
                      <div className="flex items-center gap-3">
                        <input type="checkbox" checked={tarea.completada} onChange={() => alternarTarea(tarea.id)} className="h-4 w-4 accent-emerald-500" />
                        <div>
                          <p className={`text-sm font-bold ${tarea.completada ? 'line-through' : ''}`}>{tarea.titulo}</p>
                          {tarea.detalle && <p className="text-[11px] text-slate-500">{tarea.detalle}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          tarea.prioridad === 'alta' ? 'bg-red-100 text-red-600' : tarea.prioridad === 'media' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'
                        }`}>
                          {tarea.prioridad}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">{new Date(tarea.fecha).toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit' })}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tareasDelDiaSeleccionado.length > 0 && (
              <div className="mb-5 rounded-2xl border border-orange-200 bg-orange-50 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-orange-700">Tareas del día</h3>
                  <span className="text-xs font-semibold text-orange-600">{new Date(fechaSeleccionadaCalendario).toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span>
                </div>
                <div className="space-y-2">
                  {tareasDelDiaSeleccionado.map((tarea) => (
                    <div key={tarea.id} className="flex items-center justify-between gap-3 rounded-xl border border-orange-100 bg-white px-3 py-2">
                      <div className="flex items-center gap-3">
                        <input type="checkbox" checked={!!tarea.completada} onChange={() => alternarTarea(tarea.id, !!tarea.completada)} className="h-4 w-4 accent-orange-500" />
                        <div>
                          <p className="text-sm font-bold text-slate-700">{tarea.titulo}</p>
                          {tarea.detalle && <p className="text-[11px] text-slate-500">{tarea.detalle}</p>}
                        </div>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        tarea.prioridad === 'alta' ? 'bg-red-100 text-red-600' : tarea.prioridad === 'media' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'
                      }`}>{tarea.prioridad}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <label className="text-sm font-semibold text-slate-600">Usuario:</label>
                <select className="min-w-[180px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm outline-none focus:border-orange-300">
                  <option>GDA Repuesto</option>
                </select>
              </div>

              <div className="flex items-center gap-3">
                <button type="button" onClick={mesAnterior} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 shadow-sm"><ChevronLeft size={16} /></button>
                <h2 className="min-w-[180px] text-center text-2xl font-bold capitalize text-slate-800">{nombreMes}</h2>
                <button type="button" onClick={mesSiguiente} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 shadow-sm"><ChevronRight size={16} /></button>
                <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-semibold text-slate-500">
                  <button type="button" className="rounded-md bg-white px-3 py-1.5 shadow-sm text-slate-700">Mes</button>
                  <button type="button" className="px-3 py-1.5">Semana</button>
                  <button type="button" className="px-3 py-1.5">Día</button>
                  <button type="button" className="px-3 py-1.5">Agenda</button>
                </div>
              </div>
            </div>

            <div className="mb-4 flex items-center gap-4">
              <div className="flex items-center gap-3">
                <label className="text-sm font-semibold text-slate-600">Ubicación:</label>
                <select className="min-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm outline-none focus:border-orange-300">
                  <option>G.D.A - Repuestos y Servicios (BL00...)</option>
                </select>
              </div>

              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm">
                <input type="checkbox" defaultChecked className="h-4 w-4 accent-orange-500" />
                Reservas
              </label>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-inner">
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[12px] font-bold uppercase tracking-[0.08em] text-slate-500">
                {['lun.', 'mar.', 'mié.', 'jue.', 'vie.', 'sáb.', 'dom.'].map((dia) => (
                  <div key={dia} className="py-3 border-r border-slate-200 last:border-r-0">{dia}</div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {semanas.flat().map((dia, index) => {
                  const isEmpty = typeof dia !== 'number';
                  const fechaDia = !isEmpty ? fechaISO(dia) : null;
                  const hayTareasEnDia = !isEmpty && tareasPendientes.some((t) => t.fecha === fechaDia);
                  const esSeleccionado = !isEmpty && fechaDia === fechaSeleccionadaCalendario;
                  return (
                    <div
                      key={`${index}-${dia ?? 'empty'}`}
                      onClick={() => {
                        if (!isEmpty) {
                          setFechaSeleccionadaCalendario(fechaDia);
                          setMostrarCalendario(true);
                        }
                      }}
                      className={`relative h-28 border-r border-b border-slate-200 bg-white p-2 text-left transition-colors ${isEmpty ? 'bg-slate-50/60' : 'hover:bg-slate-50 cursor-pointer'} ${esSeleccionado ? 'bg-[#f8f0d0]' : ''}`}
                    >
                      {!isEmpty && (
                        <>
                          <div className={`text-sm font-medium ${esSeleccionado ? 'text-slate-800' : 'text-slate-600'}`}>{dia}</div>
                          {hayTareasEnDia && (
                            <div className="mt-2 flex items-center gap-1">
                              <span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
                              <span className="text-[10px] font-bold text-orange-600">{tareasPendientes.filter((t) => t.fecha === fechaDia && !t.completada).length}</span>
                            </div>
                          )}
                          {esSeleccionado && <div className="mt-3 h-3 w-3 rounded-full bg-orange-400" />}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {mostrarCalendario ? renderCalendarioPantalla() : (
      <div className="bg-[#f4f7fa] min-h-screen w-full">

        {/* HEADER */}
        <div className="relative -mx-6 -mt-6 mb-0 min-h-[176px] overflow-hidden bg-[#1e3a5f] px-6 pb-6 pt-3 text-white">
          <div className="relative z-10 flex flex-col items-start gap-3">
            <div>
              <h1 className="text-2xl font-extrabold mb-1 break-words">{saludo}, {nombreDelNegocio || perfilUsuario?.empresas?.nombre || 'Mi negocio'} 👋</h1>
              <p className="text-slate-400 text-sm font-medium">{t('businessSummary')} — <span className="capitalize">{fechaHoy}</span></p>
            </div>
            <FiltroFecha value={rango} onChange={(nuevoRango) => setRango(nuevoRango)} />
          </div>
          <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full bg-sky-300/10 blur-3xl"></div>
        </div>

        {/* KPIs FILA 1 */}
        <div className="relative z-10 -mt-12 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 mb-4">
          <CardKpi icon={ShoppingCart} gradient="from-blue-500 to-blue-700" label={t('totalSales')} value={totalVentas} trend={variacionVsAnterior} vsPreviousPeriod={t('vsPreviousPeriod')} />
          <CardKpi icon={TrendingUp} gradient="from-teal-400 to-emerald-600" label="Neto" value={neto} sublabel={t('salesMinusCosts')} vsPreviousPeriod={t('vsPreviousPeriod')} />
          <CardKpi icon={FileWarning} gradient="from-orange-400 to-amber-600" label={t('billToPay')} value={deudaCompras} sublabel={t('pendingSuppliers')} vsPreviousPeriod={t('vsPreviousPeriod')} />
          <CardKpi icon={MinusCircle} gradient="from-red-500 to-rose-600" label={t('expenses')} value={totalGastos} sublabel={t('period')} vsPreviousPeriod={t('vsPreviousPeriod')} />
        </div>

        {/* KPIs FILA 2 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div className="bg-white p-4 rounded-2xl flex items-center gap-4 shadow-sm border border-slate-100">
            <div className="bg-indigo-50 text-indigo-600 p-2.5 rounded-xl"><Package size={20} strokeWidth={2.2} /></div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase">{t('totalPurchases')}</p>
              <h4 className="font-bold text-gray-800"><CountUpCurrency value={totalCompras} /></h4>
            </div>
          </div>
          <div className="bg-white p-4 rounded-2xl flex items-center gap-4 shadow-sm border border-slate-100">
            <div className="bg-orange-50 text-orange-600 p-2.5 rounded-xl"><AlertTriangle size={20} strokeWidth={2.2} /></div>
            <div>
              <p className="text-[10px] font-bold text-gray-400 uppercase">{t('purchaseDebt')}</p>
              <h4 className="font-bold text-gray-800"><CountUpCurrency value={deudaCompras} /></h4>
            </div>
          </div>
          <div className="bg-white p-4 rounded-2xl flex items-center justify-between shadow-sm border border-slate-100">
            <div className="flex items-center gap-4">
              <div className="bg-purple-50 text-purple-600 p-2.5 rounded-xl"><Handshake size={20} strokeWidth={2.2} /></div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">{t('creditsGranted')}</p>
                <h4 className="font-bold text-gray-800"><CountUpCurrency value={deudaVentas} /></h4>
              </div>
            </div>
            <button onClick={() => setTabActiva('cobrar')} className="text-xs font-bold text-blue-600 hover:underline">
              {ventasConCredito.length} ventas · Ver
            </button>
          </div>
        </div>

        {/* CAJAS ABIERTAS: solo se muestra mientras haya cajas activas */}
        {(cajasAbiertasConDatos.length > 0 || errorConsultaCajas) && (
        <div className="min-h-[204px] bg-teal-50/70 p-5 rounded-2xl shadow-sm border-y border-r border-slate-100 border-l-4 border-l-teal-400 mb-4">
          <h3 className="font-bold text-base text-slate-800 mb-2 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
            <Wallet size={18} className="text-teal-600" /> {t('openRegisters')}
            <span className="bg-teal-100 text-teal-700 text-xs font-bold px-2.5 py-0.5 rounded-full">{cajasAbiertasConDatos.length}</span>
          </h3>
          <p className="text-[11px] text-slate-500 mb-2">{t('autoRefresh')}</p>
          {errorConsultaCajas && (
            <div role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              No se pudieron consultar las cajas abiertas. Revisá que Supabase permita leer <code>caja_registros</code> para esta empresa; puede ser una política RLS.
            </div>
          )}
          <div
            className="grid gap-3"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))' }}
          >
              {cajasAbiertasConDatos.map((caja) => (
                <div key={caja.id} className="min-h-[148px] w-full min-w-0 border border-slate-100 bg-white rounded-xl p-4 shadow-sm">
                  <p className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                    <span className="text-emerald-600">👤</span> {caja.usuarioMostrado}
                  </p>
                  <div className="flex justify-between items-start mt-0.5">
                    <div>
                      <p className="text-xs text-slate-600 flex items-center gap-1">📍 {caja.ubicacionNombre}</p>
                      <p className="text-[11px] font-semibold text-teal-600 mt-1">⏱ {caja.duracion}</p>
                    </div>
                    <button 
                      onClick={() => forzarCierreCaja(caja.id)}
                      className="text-[10px] bg-red-50 text-red-600 px-2 py-1 rounded hover:bg-red-100 transition-colors font-semibold"
                      title={t('forceCloseHelp')}
                    >
                      {t('forceClose')}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 pt-2 border-t border-slate-100">
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">{t('sales')}</p>
                      <p className="text-xs font-bold text-slate-800"><CountUpCurrency value={caja.totalVentasCaja} /></p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">{t('cash')}</p>
                      <p className="text-xs font-bold text-slate-800"><CountUpCurrency value={caja.totalEfectivo} /></p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">{t('card')}</p>
                      <p className="text-xs font-bold text-slate-800"><CountUpCurrency value={caja.totalTarjeta} /></p>
                    </div>
                    <div>
                      <p className="text-[10px] font-medium text-slate-500">Transacc.</p>
                      <p className="text-xs font-bold text-slate-800">{caja.transacciones}</p>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
        )}

        {/* RESUMEN DE VENTAS */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <CardKpi compact icon={CalendarDays} gradient="from-slate-500 to-slate-700" label="Ventas del período" value={ventasSemana} trend={variacionVsAnterior} vsPreviousPeriod={t('vsPreviousPeriod')} />
          <CardKpi compact icon={CalendarDays} gradient="from-slate-500 to-slate-700" label="Promedio diario" value={ventasMes} trend={variacionVsAnterior} vsPreviousPeriod={t('vsPreviousPeriod')} />
        </div>

        {/* GRÁFICO ÚLTIMOS DÍAS + COMPOSICIÓN */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
            <h3 className="font-black text-gray-800 mb-6 flex items-center gap-2"><LineChart size={20} className="text-blue-500" /> Ventas del período seleccionado</h3>
            <div className="h-[240px] sm:h-[300px] w-full min-w-0">
              {datosUltimos30Dias.some((d) => d.total > 0) ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={datosUltimos30Dias}>
                    <defs>
                      <linearGradient id="colorUv" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} interval="preserveStartEnd" />
                    <Tooltip formatter={(value) => formatCurrency(value)} />
                    <Area type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorUv)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-gray-400">{t('noSalesPeriod')}</div>
              )}
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
            <h3 className="font-black text-gray-800 mb-6 flex items-center gap-2"><PieChartIcon size={20} className="text-blue-500" /> Composición de pagos del período</h3>
            <div className="relative h-[240px] sm:h-[300px] w-full min-w-0">
              {datosComposicionPagos.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={datosComposicionPagos}
                      innerRadius={65}
                      outerRadius={108}
                      paddingAngle={2}
                      dataKey="value"
                      activeIndex={pagoActivo}
                      activeShape={{ outerRadius: 118, stroke: '#ffffff', strokeWidth: 3 }}
                      label={({ name, percent }) => `${name}: ${Math.round(percent * 100)}%`}
                      labelLine
                      onMouseEnter={(_, index) => setPagoActivo(index)}
                      onMouseLeave={() => setPagoActivo(null)}
                    >
                      {datosComposicionPagos.map((entry, index) => {
                        const colores = { Efectivo: '#4361ee', Transferencia: '#2ec4b6', Tarjeta: '#ff9f1c' };
                        const atenuar = pagoActivo !== null && pagoActivo !== index;
                        return (
                          <Cell
                            key={entry.name}
                            fill={colores[entry.name] || COLORS[index % COLORS.length]}
                            fillOpacity={atenuar ? 0.28 : 1}
                            onMouseEnter={() => setPagoActivo(index)}
                            style={{ cursor: 'pointer', transition: 'fill-opacity 180ms ease' }}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const { name, value } = payload[0];
                        const porcentaje = totalComposicionPagos > 0 ? ((Number(value) / totalComposicionPagos) * 100).toFixed(1) : '0.0';
                        return (
                          <div className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-white shadow-xl">
                            <p className="text-[11px] font-bold">{name}</p>
                            <p className="text-xs font-semibold">{porcentaje}%</p>
                            <p className="text-xs">Monto: {formatCurrency(value)}</p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-gray-400">{t('noDataPeriod')}</div>
              )}
            </div>
          </div>
        </div>

        {/* VENTAS VS COMPRAS VS GASTOS + TOP PRODUCTOS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
            <h3 className="font-black text-gray-800 mb-6 flex items-center gap-2"><BarChart3 size={20} className="text-blue-500" /> {t('salesPurchasesExpenses')} del período</h3>
            <div className="h-[230px] sm:h-[280px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={datos6meses}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                  <Legend />
                  <Bar dataKey="Ventas" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Compras" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Gastos" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
            <h3 className="font-black text-gray-800 mb-4 flex items-center gap-2"><Trophy size={20} className="text-yellow-500" /> {t('topProducts')}</h3>
            {!hayDetalleVentas || topProductos.length === 0 ? (
              <div className="text-center text-gray-400 text-sm py-10">
                {t('noDetailedSales')}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {topProductos.map((p, i) => (
                  <div key={p.nombre} className="flex items-center gap-3 p-2 -mx-2 rounded-xl transition-all duration-200 hover:bg-slate-50 hover:translate-x-1 cursor-pointer">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black text-white ${i === 0 ? 'bg-yellow-400' : i === 1 ? 'bg-gray-400' : i === 2 ? 'bg-orange-400' : 'bg-gray-300'
                      }`}>{i + 1}</span>
                    <span className="text-sm font-medium text-gray-700 flex-1 truncate">{p.nombre}</span>
                    <span className="text-xs font-bold text-blue-600">{formatCurrency(p.total)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RECOMENDACIONES */}
        {recomendaciones.length > 0 && (
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-4">
            <h3 className="font-black text-gray-800 mb-4 flex items-center gap-2"><Lightbulb size={20} className="text-amber-500" /> {t('recommendations')}</h3>
            <div className="flex flex-col gap-2">
              {recomendaciones.map((r, i) => (
                <div key={i} className={`border rounded-lg px-4 py-3 transition-all duration-300 hover:shadow-md hover:-translate-y-1 cursor-pointer ${colorRecomendacion(r.tipo)}`}>
                  <p className="font-bold text-sm flex items-center gap-2">{iconoRecomendacion(r.tipo)} {r.titulo}</p>
                  <p className="text-xs mt-0.5">{r.texto}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AÑO FISCAL ACTUAL */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-4">
          <h3 className="font-black text-gray-800 mb-6 flex items-center gap-2"><CalendarRange size={20} className="text-blue-500" /> Ventas mensuales del período</h3>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datosAnioFiscal}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="total" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* TABS: DEUDAS POR COBRAR / PAGAR / STOCK BAJO */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-4">
          <div className="flex gap-2 mb-4 border-b border-gray-100">
            {[
              { key: 'cobrar', label: t('accountsReceivable'), icon: Wallet, count: deudasCobrar.length },
              { key: 'pagar', label: t('accountsPayable'), icon: FileWarning, count: deudasPagar.length },
              { key: 'stock', label: t('lowStock'), icon: Boxes, count: stockBajo.length },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setTabActiva(tab.key)}
                className={`px-4 py-2 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${tabActiva === tab.key ? 'border-orange-500 text-orange-600' : 'border-transparent text-gray-400 hover:text-gray-600'
                  }`}
              >
                <tab.icon size={16} /> {tab.label} {tab.count > 0 && <span className="ml-1 text-xs">({tab.count})</span>}
              </button>
            ))}
          </div>

          {tabActiva === 'cobrar' && (
            deudasCobrar.length === 0 ? (
              <p className="text-center text-gray-400 text-sm py-8">{t('noReceivables')} 🎉</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-gray-400 text-xs uppercase">
                  <tr>
                    <th className="text-left py-2">{t('customers')}</th>
                    <th className="text-left py-2">{t('invoiceNumber')}</th>
                    <th className="text-right py-2">{t('amountDue')}</th>
                    <th className="text-right py-2">{t('action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {deudasCobrar.map((d, i) => (
                    <tr key={i} className="border-t border-gray-50 hover:bg-slate-50 transition-colors">
                      <td className="py-2 font-medium text-gray-700">{d.cliente}</td>
                      <td className="py-2 text-blue-600 font-semibold">{String(d.factura).slice(0, 8).toUpperCase()}</td>
                      <td className="py-2 text-right font-bold text-red-600">{formatCurrency(d.monto)}</td>
                      <td className="py-2 text-right">
                        <button
                          onClick={() => abrirModalPagoInicio(d)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-md inline-flex items-center gap-1.5 transition-colors"
                        >
                          💵 Monto total pagado o pago parcial
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tabActiva === 'pagar' && (
            deudasPagar.length === 0 ? (
              <p className="text-center text-gray-400 text-sm py-8">{t('noPayables')} 🎉</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-gray-400 text-xs uppercase">
                  <tr><th className="text-left py-2">{t('suppliers')}</th><th className="text-left py-2">{t('invoice')}</th><th className="text-right py-2">{t('amount')}</th></tr>
                </thead>
                <tbody>
                  {deudasPagar.map((d, i) => (
                    <tr key={i} className="border-t border-gray-50 hover:bg-slate-50 transition-colors cursor-pointer">
                      <td className="py-2 font-medium text-gray-700">{d.proveedor}</td>
                      <td className="py-2 text-gray-500">{d.factura}</td>
                      <td className="py-2 text-right font-bold text-orange-600">{formatCurrency(d.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tabActiva === 'stock' && (
            stockBajo.length === 0 ? (
              <p className="text-center text-gray-400 text-sm py-8">{t('stockGood')} 🎉</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-gray-400 text-xs uppercase">
                  <tr><th className="text-left py-2">{t('products')}</th><th className="text-left py-2">SKU</th><th className="text-right py-2">{t('stock')}</th></tr>
                </thead>
                <tbody>
                  {stockBajo.map((p, i) => (
                    <tr key={i} className="border-t border-gray-50 hover:bg-slate-50 transition-colors cursor-pointer">
                      <td className="py-2 font-medium text-gray-700">{p.nombre}</td>
                      <td className="py-2 text-gray-500">{p.sku}</td>
                      <td className="py-2 text-right font-bold text-red-600">{p.stock} u.</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
        </div>

        {/* ALERTA DE CADUCIDAD */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-4">
          <h3 className="font-black text-gray-800 mb-4 flex items-center gap-2"><Clock size={20} className="text-orange-500" /> Alerta de caducidad</h3>
          {!hayCaducidad ? (
            <p className="text-center text-gray-400 text-sm py-8">
              Tus productos todavía no tienen fecha de vencimiento cargada.
            </p>
          ) : alertaCaducidad.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-8">No hay productos por vencer en los próximos 90 días. 🎉</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-gray-400 text-xs uppercase">
                <tr><th className="text-left py-2">Producto</th><th className="text-left py-2">Ubicación</th><th className="text-center py-2">Stock</th><th className="text-right py-2">Expira</th></tr>
              </thead>
              <tbody>
                {alertaCaducidad.map((p, i) => (
                  <tr key={i} className="border-t border-gray-50 hover:bg-slate-50 transition-colors cursor-pointer">
                    <td className="py-2 font-medium text-gray-700">{p.nombre}</td>
                    <td className="py-2 text-gray-500">{p.ubicacion}</td>
                    <td className="py-2 text-center">{p.stock} u.</td>
                    <td className="py-2 text-right font-bold text-orange-600">{new Date(p.expira).toLocaleDateString('es-PY')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* ÓRDENES DE VENTA */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-50 transition-all duration-300 hover:shadow-xl hover:border-gray-200">
          <h3 className="font-black text-gray-800 mb-4 flex items-center gap-2"><Receipt size={20} className="text-blue-500" /> Órdenes de venta (pedidos pendientes)</h3>
          {ordenesVenta.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-8">No hay órdenes pendientes.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-gray-400 text-xs uppercase">
                <tr><th className="text-left py-2">Fecha</th><th className="text-left py-2">Cliente</th><th className="text-left py-2">Estado</th><th className="text-right py-2">Artículos</th></tr>
              </thead>
              <tbody>
                {ordenesVenta.map((o, i) => (
                  <tr key={i} className="border-t border-gray-50 hover:bg-slate-50 transition-colors cursor-pointer">
                    <td className="py-2 text-gray-500">{o.fecha ? new Date(o.fecha).toLocaleDateString('es-PY') : '—'}</td>
                    <td className="py-2 font-medium text-gray-700">{o.cliente}</td>
                    <td className="py-2"><span className="bg-yellow-50 text-yellow-700 text-xs font-bold px-2 py-1 rounded">{o.estado}</span></td>
                    <td className="py-2 text-right">{o.cantidad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

      </div>
      )}

      {mostrarModalTarea && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-4" onClick={() => setMostrarModalTarea(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-800">Agregar a hacer</h3>
              <button type="button" onClick={() => setMostrarModalTarea(false)} className="rounded-lg border border-slate-200 px-2 py-1 text-slate-500 hover:bg-slate-100">✕</button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Título</label>
                <input
                  type="text"
                  value={nuevaTarea.titulo}
                  onChange={(e) => setNuevaTarea((prev) => ({ ...prev, titulo: e.target.value }))}
                  placeholder="Ej: Revisar stock de baterías"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-orange-300 focus:ring-2 focus:ring-orange-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Fecha</label>
                  <input
                    type="date"
                    value={nuevaTarea.fecha}
                    onChange={(e) => setNuevaTarea((prev) => ({ ...prev, fecha: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-orange-300 focus:ring-2 focus:ring-orange-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Prioridad</label>
                  <select
                    value={nuevaTarea.prioridad}
                    onChange={(e) => setNuevaTarea((prev) => ({ ...prev, prioridad: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-orange-300 focus:ring-2 focus:ring-orange-100"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Media</option>
                    <option value="baja">Baja</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Detalle</label>
                <textarea
                  value={nuevaTarea.detalle}
                  onChange={(e) => setNuevaTarea((prev) => ({ ...prev, detalle: e.target.value }))}
                  rows={3}
                  placeholder="Detalle opcional..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-orange-300 focus:ring-2 focus:ring-orange-100"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setMostrarModalTarea(false)} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
              <button type="button" onClick={guardarTarea} className="rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600">Guardar tarea</button>
            </div>
          </div>
        </div>
      )}

      {mostrarRecordatorios && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-4" onClick={() => setMostrarRecordatorios(false)}>
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between sticky top-0 bg-white pb-4">
              <h3 className="text-lg font-black text-slate-800">🔔 Recordatorios y Solicitudes</h3>
              <button type="button" onClick={() => setMostrarRecordatorios(false)} className="rounded-lg border border-slate-200 px-2 py-1 text-slate-500 hover:bg-slate-100">✕</button>
            </div>

            <div className="space-y-4">
              {/* TAREAS DE HOY */}
              {solicitudesPendientes.some(s => s.tipo === 'tarea') && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <h4 className="mb-3 font-bold text-blue-700 flex items-center gap-2">
                    <span>✓</span> Tareas para Hoy ({solicitudesPendientes.filter(s => s.tipo === 'tarea').length})
                  </h4>
                  <div className="space-y-2">
                    {solicitudesPendientes.filter(s => s.tipo === 'tarea').map((tarea) => (
                      <div key={tarea.id} className="rounded-lg bg-white p-3 border border-blue-100">
                        <p className="text-sm font-bold text-slate-800">{tarea.titulo}</p>
                        {tarea.detalle && <p className="text-xs text-slate-600 mt-1">{tarea.detalle}</p>}
                        <span className={`inline-block text-[10px] font-bold uppercase mt-2 rounded-full px-2 py-0.5 ${
                          tarea.prioridad === 'alta' ? 'bg-red-100 text-red-600' : tarea.prioridad === 'media' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'
                        }`}>
                          {tarea.prioridad}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* OT PENDIENTES */}
              {otPendientes.length > 0 && (
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
                  <h4 className="mb-3 font-bold text-orange-700 flex items-center gap-2">
                    <span>🔧</span> Órdenes de Trabajo Pendientes ({otPendientes.length})
                  </h4>
                  <div className="space-y-2">
                    {otPendientes.map((ot) => (
                      <div key={ot.id} className="rounded-lg bg-white p-3 border border-orange-100">
                        <p className="text-sm font-bold text-slate-800">{ot.numero_ot}</p>
                        <p className="text-xs text-slate-600">{ot.cliente}</p>
                        <p className="text-[11px] text-orange-600 font-semibold mt-1">{ot.estado || 'Sin completar'}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PAGOS VENCIDOS */}
              {solicitudesPendientes.filter(s => s.tipo !== 'tarea').length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                  <h4 className="mb-3 font-bold text-red-700 flex items-center gap-2">
                    <span>💰</span> Pagos Vencidos ({solicitudesPendientes.filter(s => s.tipo !== 'tarea').length})
                  </h4>
                  <div className="space-y-2">
                    {solicitudesPendientes.filter(s => s.tipo !== 'tarea').map((pago) => (
                      <div key={pago.id} className="rounded-lg bg-white p-3 border border-red-100">
                        <p className="text-sm font-bold text-slate-800">{pago.cliente}</p>
                        <p className="text-xs text-slate-600">{new Date(pago.fecha).toLocaleDateString('es-PY')}</p>
                        <p className="text-[11px] text-red-600 font-semibold mt-1">Debe: {formatCurrency(pago.saldo_pendiente)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {solicitudesPendientes.length === 0 && otPendientes.length === 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                  <p className="text-emerald-700 font-bold">✅ ¡Todo al día! No hay recordatorios pendientes</p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setMostrarRecordatorios(false)} className="rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-600">Entendido</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Monto total pagado o pago parcial */}
      {deudaPagar && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4" onClick={() => setDeudaPagar(null)}>
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>

            {/* Encabezado */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 flex justify-between items-center flex-shrink-0">
              <h3 className="text-white font-bold text-base">Monto total pagado o pago parcial</h3>
              <button onClick={() => setDeudaPagar(null)} className="text-white/80 hover:text-white text-xl leading-none">✕</button>
            </div>

            <div className="overflow-y-auto p-6 text-sm">

              {/* Resumen: Cliente / Factura / Cantidad total */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                  <p className="text-xs font-bold text-gray-400 uppercase mb-1">Cliente</p>
                  <p className="font-bold text-gray-800">{deudaPagar.cliente}</p>
                  <p className="text-xs text-gray-500 mt-1">Empresa: {nombreDelNegocio || '—'}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                  <p className="text-xs font-bold text-gray-400 uppercase mb-1">Factura no.</p>
                  <p className="font-bold text-gray-800">{String(deudaPagar.factura).slice(0, 8).toUpperCase()}</p>
                  <p className="text-xs text-gray-500 mt-1">Ubicación: {nombreDelNegocio || '—'}</p>
                  <p className="text-xs text-gray-500">Nota de pago: {deudaPagar.nota || '--'}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                  <p className="text-xs font-bold text-gray-400 uppercase mb-1">Cantidad total</p>
                  <p className="font-bold text-gray-800">{formatCurrency(deudaPagar.total)}</p>
                </div>
              </div>

              <p className="text-xs font-bold text-gray-500 mb-4">
                Pago Realizado: <span className="text-emerald-600">{formatCurrency(deudaPagar.total - deudaPagar.monto)}</span>
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Método de pago:*</label>
                  <select
                    value={metodoPagoInicio}
                    onChange={(e) => setMetodoPagoInicio(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2.5 text-sm bg-white outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Transferencia">Transferencia</option>
                    <option value="Tarjeta">Tarjeta</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Pagado el:*</label>
                  <input
                    type="date"
                    value={fechaPagoInicio}
                    onChange={(e) => setFechaPagoInicio(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2.5 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Cantidad:*</label>
                  <input
                    type="number"
                    value={cantidadPagoInicio}
                    onChange={(e) => setCantidadPagoInicio(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2.5 text-sm outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Cuenta de pago:</label>
                  <select
                    value={cuentaPagoInicio}
                    onChange={(e) => setCuentaPagoInicio(e.target.value)}
                    className="w-full border border-gray-300 rounded-md p-2.5 text-sm bg-white outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="Ninguna">Ninguna</option>
                    <option value="Caja">Caja</option>
                    <option value="Banco">Cuenta bancaria</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Documento adjunto:</label>
                  <label className="flex items-center gap-2 border border-gray-300 rounded-md p-2.5 text-sm cursor-pointer hover:bg-gray-50">
                    <span className="bg-orange-500 text-white text-xs font-bold px-2 py-1 rounded">Seleccionar archivo</span>
                    <span className="text-gray-400 text-xs truncate">{nombreDocumentoPagoInicio || (subiendoDocumentoInicio ? 'Subiendo...' : 'Ningún archivo seleccionado')}</span>
                    <input type="file" onChange={manejarDocumentoPagoInicio} className="hidden" />
                  </label>
                  <p className="text-[10px] text-gray-400 mt-1">Archivo permitido: .pdf, .csv, .zip, .doc, .docx, .jpeg, .jpg, .png, .p12</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Nota de pago:</label>
                <textarea
                  value={notaPagoInicio}
                  onChange={(e) => setNotaPagoInicio(e.target.value)}
                  rows={3}
                  className="w-full border border-gray-300 rounded-md p-2.5 text-sm outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="border-t px-6 py-4 flex justify-end gap-3 flex-shrink-0 bg-white">
              <button onClick={() => setDeudaPagar(null)} className="bg-gray-200 text-gray-700 px-6 py-2.5 rounded-md font-medium hover:bg-gray-300">
                Cerrar
              </button>
              <button
                onClick={confirmarPagoInicio}
                disabled={guardandoPagoInicio}
                className="bg-orange-500 hover:bg-orange-600 text-white px-8 py-2.5 rounded-md font-bold disabled:opacity-60"
              >
                {guardandoPagoInicio ? 'Guardando...' : '✓ Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Inicio;
