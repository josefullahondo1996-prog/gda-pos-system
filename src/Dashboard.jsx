import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from './supabaseClient';
import {
  LayoutDashboard, Users, Contact, Package, Factory, Wrench, ChevronDown,
  ArrowDownToLine, ArrowUpFromLine, BarChart3, ShoppingCart, LogOut, Settings,
  MapPin, MapPinned, Home, UserRound, FileText, Barcode, Printer, Percent, ClipboardList, CreditCard, ArrowRightLeft,
  Menu, X, ChevronLeft, DollarSign, BookOpen, Truck, ShoppingBag, Clock3, Building2, CircleHelp, CalendarDays, ShieldCheck, Mail, ClipboardCheck, QrCode, Bell, AlertTriangle, CalendarClock, PackageX, UtensilsCrossed, PhoneCall
} from 'lucide-react';
import { LanguageSelector, useLanguage } from './LanguageContext';
import LogoPyPos from './LogoPyPos';
import GuiaInicial from './GuiaInicial';
const SoporteRepartidor = lazy(() => import('./SoporteRepartidor'));

import { useUbicacionUsuario } from './utils/useUbicacion';
import { useEmpresaInfo } from './utils/useEmpresa';
import { useConfiguracionEmpresa } from './utils/useConfiguracionEmpresa';
import { useAlertasInventario } from './utils/useAlertasInventario';

// Las vistas del ERP se descargan al abrirlas para reducir el paquete inicial.
const ConfiguracionEmpresa = lazy(() => import('./ConfiguracionEmpresa'));
const ConfiguracionFacturaElectronica = lazy(() => import('./ConfiguracionFacturaElectronica'));
const ConfiguracionModulos = lazy(() => import('./ConfiguracionModulos'));
const OT = lazy(() => import('./OT'));
const UbicacionesComerciales = lazy(() => import('./UbicacionesComerciales'));
const ListaVentas = lazy(() => import('./ListaVentas'));
const TodasLasVentas = lazy(() => import('./TodasLasVentas'));
const DescuentosVentas = lazy(() => import('./DescuentosVentas'));
const DevolucionesCompras = lazy(() => import('./DevolucionesCompras'));
const DevolucionesVentas = lazy(() => import('./DevolucionesVentas'));
const ImportarVentas = lazy(() => import('./ImportarVentas'));
const Inicio = lazy(() => import('./Inicio'));
const GraficosDashboard = lazy(() => import('./GraficosDashboard'));
const PuntoDeVenta = lazy(() => import('./PuntoDeVenta'));
const ListaProductos = lazy(() => import('./ListaProductos'));
const EditorPreciosGrupoProducto = lazy(() => import('./ModulosProductos').then((modulo) => ({ default: modulo.EditorPreciosGrupoProducto })));
const HistorialExistencias = lazy(() => import('./HistorialExistencias'));
const Catalogo = lazy(() => import('./Catalogo'));
const AgregarProducto = lazy(() => import('./AgregarProducto'));
const Marcas = lazy(() => import('./Marcas'));
const Categorias = lazy(() => import('./Categorias'));
const Unidades = lazy(() => import('./Unidades'));
const GestorCompras = lazy(() => import('./GestorCompras'));
const CuentasPorCobrar = lazy(() => import('./CuentasPorCobrar'));
const Clientes = lazy(() => import('./Clientes'));
const AbrirCaja = lazy(() => import('./AbrirCaja'));
const AgregarCompra = lazy(() => import('./AgregarCompra'));
const Proveedores = lazy(() => import('./Proveedores'));
const NuevoGasto = lazy(() => import('./NuevoGasto'));
const ReporteCierreCaja = lazy(() => import('./ReporteCierreCaja'));
const CajaRegistradora = lazy(() => import('./CajaRegistradora'));
const GananciasPerdidas = lazy(() => import('./GananciasPerdidas'));
const Usuarios = lazy(() => import('./Usuarios'));
const Roles = lazy(() => import('./Roles'));
const ListaCajas = lazy(() => import('./Listacajas'));
const InformeCajaPago = lazy(() => import('./InformeCajaPago'));
const VentasPorProducto = lazy(() => import('./VentasPorProductoClonado'));
const ComprasPorProducto = lazy(() => import('./ComprasPorProductoDetalle'));
const CobroDeVentas = lazy(() => import('./CobroDeVentas'));
const GruposClientes = lazy(() => import('./GruposClientes'));
const Gastos = lazy(() => import('./Gastos'));
const CategoriasGastos = lazy(() => import('./CategoriasGastos'));
const VendedoresComisiones = lazy(() => import('./VendedoresComisiones'));
const PanelDesarrollador = lazy(() => import('./PanelDesarrollador'));
const AsistenteLlamadas = lazy(() => import('./AsistenteLlamadas'));
const VentasPorPersonal = lazy(() => import('./VentasPorPersonal'));
const Pedidos = lazy(() => import('./Pedidos'));
const Restaurante = lazy(() => import('./Restaurante'));
const RepartidorEntregas = lazy(() => import('./RepartidorEntregas'));
const InformesOperativos = lazy(() => import('./InformesOperativos'));
const InformesMicdepos = lazy(() => import('./InformesMicdepos'));
const TransferenciasStock = lazy(() => import('./TransferenciasStock'));
const AjustesStock = lazy(() => import('./AjustesStock'));
const ImportarDatos = lazy(() => import('./ImportarDatos'));
const Fabricacion = lazy(() => import('./Fabricacion'));
const PlantillasNotificacion = lazy(() => import('./PlantillasNotificacion'));
const VariacionesProductos = lazy(() => import('./VariacionesProductos'));
const Cotizaciones = lazy(() => import('./Cotizaciones'));
const FlujoFondos = lazy(() => import('./FlujoFondos'));
const Envios = lazy(() => import('./Envios'));
const RemisionesElectronicas = lazy(() => import('./RemisionesElectronicas'));
const CatalogoQR = lazy(() => import('./CatalogoQR'));
const RestauranteMesas = lazy(() => import('./RestauranteMesas'));
const ImprimirEtiquetasProductos = lazy(() => import('./ModulosProductos').then((m) => ({ default: m.ImprimirEtiquetasProductos })));
const ImportarStockInicial = lazy(() => import('./ModulosProductos').then((m) => ({ default: m.ImportarStockInicial })));
const GruposPreciosVenta = lazy(() => import('./GruposPreciosVenta'));
const MesaCambios = lazy(() => import('./MesaCambios'));
const GarantiasProductos = lazy(() => import('./ModulosProductos').then((m) => ({ default: m.GarantiasProductos })));

export default function Dashboard({ session, perfilUsuario, initialView = 'inicio' }) {
  const { t, locale } = useLanguage();
  const empresaInfo = useEmpresaInfo();
  const { ajustes: ajustesEmpresa } = useConfiguracionEmpresa(empresaInfo.id);
  const { alertas: alertasInventario, cargando: cargandoAlertasInventario, error: errorAlertasInventario } = useAlertasInventario(empresaInfo.id, ajustesEmpresa.stock_expiry_alert_days);
  const formatoFechaEmpresa = ajustesEmpresa.date_format || 'dd/mm/yyyy';
  const fechaPartesEmpresa = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: ajustesEmpresa.time_zone || 'America/Asuncion', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).map((parte) => [parte.type, parte.value]));
  const fechaHeaderEmpresa = formatoFechaEmpresa.replace(/dd|mm|yyyy/g, (token) => ({ dd: fechaPartesEmpresa.day, mm: fechaPartesEmpresa.month, yyyy: fechaPartesEmpresa.year })[token]);
  // === CONTROL DE ACCESO POR ROL (va primero, vistaActiva lo necesita) ===
  const { id: ubicacionUsuarioId, ve_todas: usuarioVeTodas } = useUbicacionUsuario();
  const nombreRol = (perfilUsuario?.roles?.nombre || '').toLowerCase();
  const esAdmin = nombreRol.includes('admin');
  const esAdminDelivery = esAdmin || perfilUsuario?.roles?.permisos?.ventas_pos?.['Acceder al Punto de Venta'] === true;
  const esDesarrollador = perfilUsuario?.es_desarrollador === true || nombreRol.includes('desarrollador') || nombreRol.includes('developer');
  const permisosRol = perfilUsuario?.roles?.permisos || null;
  const [esRepartidorHabilitado, setEsRepartidorHabilitado] = useState(false);

  useEffect(() => {
    let vigente = true;
    const verificarRepartidor = async () => {
      const empresaId = perfilUsuario?.empresa_id || empresaInfo?.id;
      const usuarioId = perfilUsuario?.auth_user_id;
      if (!empresaId || !usuarioId) { setEsRepartidorHabilitado(false); return; }
      const { data, error } = await supabase.from('delivery_repartidores')
        .select('usuario_auth_id')
        .eq('empresa_id', empresaId)
        .eq('usuario_auth_id', usuarioId)
        .eq('activo', true)
        .maybeSingle();
      if (vigente) setEsRepartidorHabilitado(!error && !!data);
    };
    verificarRepartidor();
    return () => { vigente = false; };
  }, [perfilUsuario?.empresa_id, perfilUsuario?.auth_user_id, empresaInfo?.id]);

  const puedeVerPermiso = (categoria, permiso) => esAdmin
    || permisosRol?.[categoria]?.[permiso] === true;

  const puedeVerVista = (vista) => {
    if (vista === 'asistente_llamadas') return esDesarrollador;
    if (vista === 'restaurante' && ajustesEmpresa.enable_table_qr_orders !== true) return false;
    if (vista === 'repartidor_entregas' && ajustesEmpresa.enable_table_qr_orders !== true && !esRepartidorHabilitado) return false;
    if (ajustesEmpresa.module_settings_explicit) {
      const moduloPorVista = {
        compras: 'module_1', agregar_compra: 'module_1', devoluciones_compra: 'module_1',
        todas_ventas: 'module_2', devoluciones_ventas: 'module_2', pedidos: 'module_2', cotizaciones: 'module_2', cobros: 'module_2', descuentos_ventas: 'module_2', importar_ventas: 'module_2',
        pos: 'module_3', transferencias_stock: 'module_4', ajustes_stock: 'module_5',
        gastos: 'module_6', agregar_gasto: 'module_6', categorias_gastos: 'module_6',
        cajas: 'module_7', caja_registradora: 'module_7', informe_caja_pago: 'module_7', flujo_fondos: 'module_7', mesa_cambios: 'module_mesa_cambios',
      };
      const modulo = moduloPorVista[vista];
      if (modulo && ajustesEmpresa[modulo] === false) return false;
    }
    if (esAdmin) return true;
    // El alta explícita en delivery_repartidores habilita solo la bandeja propia;
    // la consulta y las acciones siguen limitadas por RLS/RPC al usuario autenticado.
    if (vista === 'repartidor_entregas' && esRepartidorHabilitado) return true;
    if (esRepartidorHabilitado && ['soporte_repartidor', 'plantillas_notificacion'].includes(vista)) return true;
    if (vista === 'admin_desarrollador') return esDesarrollador;
    if (vista === 'importar_contactos') {
      return puedeVerPermiso('clientes_proveedores', 'Agregar cliente')
        || puedeVerPermiso('clientes_proveedores', 'Agregar proveedor');
    }
    const permisoPorVista = {
      ot: ['ot', 'Ver órdenes de trabajo'],
      config_empresa: ['configuraciones', 'Acceso a configuraciones generales del sistema'], config_factura: ['configuraciones', 'Acceso a configuraciones generales del sistema'], config_modulos: ['configuraciones', 'Acceso a configuraciones generales del sistema'],
      ubicaciones_comerciales: ['ubicaciones', 'Ver ubicaciones'], clientes: ['clientes_proveedores', 'Ver clientes'], proveedores: ['clientes_proveedores', 'Ver proveedores'], grupos_clientes: ['clientes_proveedores', 'Ver clientes'],
      catalogo: ['productos', 'Ver productos'], stock_history: ['productos', 'Ver productos'], agregar_producto: ['productos', 'Agregar producto'], marcas: ['productos', 'Ver marcas'], categorias: ['productos', 'Ver productos'], unidades: ['productos', 'Ver unidades'], precio_grupo_producto: ['productos', 'Ver productos'], catalogo_qr: ['productos', 'Ver productos'], imprimir_etiquetas: ['productos', 'Ver productos'], variaciones_productos: ['productos', 'Ver productos'], grupos_precios_venta: ['productos', 'Ver productos'], garantias_productos: ['productos', 'Ver productos'], importar_productos: ['productos', 'Agregar producto'], importar_stock_inicial: ['productos', 'Ajustar stock'], transferencias_stock: ['productos', 'Transferir stock'], ajustes_stock: ['productos', 'Ajustar stock'], fabricacion: ['productos', 'Ajustar stock'],
      compras: ['compras', 'Ver compras'], agregar_compra: ['compras', 'Agregar compra'], devoluciones_compra: ['compras', 'Ver compras'], gastos: ['gastos', 'Ver gastos'], agregar_gasto: ['gastos', 'Agregar gasto'], categorias_gastos: ['gastos', 'Ver gastos'],
      todas_ventas: ['ventas_pos', 'Ver ventas de otros usuarios'], pos: ['ventas_pos', 'Acceder al Punto de Venta'], cobros: ['ventas_pos', 'Registrar venta a crédito'], devoluciones_ventas: ['ventas_pos', 'Devolver venta'], descuentos_ventas: ['ventas_pos', 'Aplicar descuentos'], cotizaciones: ['ventas_pos', 'Acceder al Punto de Venta'], pedidos: ['ventas_pos', 'Acceder al Punto de Venta'], restaurante: ['ventas_pos', 'Acceder al Punto de Venta'], repartidor_entregas: ['delivery_repartidor', 'Ver entregas asignadas'], importar_ventas: ['ventas_pos', 'Acceder al Punto de Venta'], envios: ['ventas_pos', 'Acceder al Punto de Venta'], remisiones_electronicas: ['ventas_pos', 'Acceder al Punto de Venta'],
      cajas: ['caja', 'Ver caja registradora (histórico)'], informe_caja_pago: ['caja', 'Ver caja registradora (histórico)'], mesa_cambios: ['caja', 'Ver caja registradora (histórico)'], caja_registradora: ['informes', 'Ver Caja registradora'], ganancias_perdidas: ['informes', 'Ver Ganancias y Pérdidas'], flujo_fondos: ['informes', 'Ver Caja registradora'], ventas_por_producto: ['informes', 'Exportar reportes (CSV/Excel/PDF)'], compras_por_producto: ['informes', 'Exportar reportes (CSV/Excel/PDF)'], cobro_de_ventas: ['informes', 'Exportar reportes (CSV/Excel/PDF)'], vendedores_comisiones: ['informes', 'Exportar reportes (CSV/Excel/PDF)'], ventas_por_personal: ['informes', 'Exportar reportes (CSV/Excel/PDF)'], informes_operativos: ['informes', 'Exportar reportes (CSV/Excel/PDF)'], informes_micdepos: ['informes', 'Exportar reportes (CSV/Excel/PDF)'], usuarios: ['usuarios', 'Ver usuarios'], roles: ['roles', 'Ver roles'], plantillas_notificacion: ['configuraciones', 'Acceso a configuraciones generales del sistema'],
    };
    const permiso = permisoPorVista[vista];
    if (!permiso) return false;
    if (vista === 'pos') return puedeVerPermiso(...permiso) || puedeVerPermiso('ventas_pos', 'Solo Punto de Venta (bloquea todo lo demás)');
    return puedeVerPermiso(...permiso);
  };

  const vistaPorRuta = {
    '/': 'inicio', '/usuarios': 'usuarios', '/roles': 'roles', '/proveedores': 'proveedores', '/clientes': 'clientes', '/grupos_clientes': 'grupos_clientes', '/importar-contactos': 'importar_contactos',
    '/catalogo': 'catalogo', '/agregar_producto': 'agregar_producto', '/imprimir-etiquetas': 'imprimir_etiquetas', '/variaciones-productos': 'variaciones_productos', '/importar-productos': 'importar_productos', '/importar-stock-inicial': 'importar_stock_inicial', '/grupos-precios-venta': 'grupos_precios_venta', '/unidades': 'unidades', '/categorias': 'categorias', '/marcas': 'marcas', '/garantias': 'garantias_productos', '/catalogo-qr': 'catalogo_qr',
    '/fabricacion': 'fabricacion', '/ot': 'ot', '/compras': 'compras', '/agregar_compra': 'agregar_compra', '/devoluciones_compra': 'devoluciones_compra', '/todas_ventas': 'todas_ventas', '/pos': 'pos', '/cobros': 'cobros', '/presupuestos': 'cotizaciones', '/envios': 'envios', '/remisiones-electronicas': 'remisiones_electronicas', '/descuentos': 'descuentos_ventas', '/devoluciones-ventas': 'devoluciones_ventas', '/importar-ventas': 'importar_ventas', '/transferencias-stock': 'transferencias_stock', '/transferencias-stock/nuevo': 'transferencias_stock', '/control-stock': 'ajustes_stock', '/control-stock/nuevo': 'ajustes_stock', '/gastos': 'gastos', '/gastos/agregar': 'agregar_gasto', '/gastos/categorias': 'categorias_gastos', '/cajas': 'cajas', '/informe-caja-pago': 'informe_caja_pago', '/ganancias_perdidas': 'ganancias_perdidas', '/caja_registradora': 'caja_registradora', '/vendedores-comisiones': 'vendedores_comisiones', '/ventas-por-personal': 'ventas_por_personal', '/mesa-cambios': 'mesa_cambios', '/pedidos': 'pedidos', '/plantillas-notificacion': 'plantillas_notificacion', '/config_empresa': 'config_empresa', '/ubicaciones_comerciales': 'ubicaciones_comerciales', '/invoice-schemes': 'config_modulos', '/barcodes': 'config_modulos', '/printers': 'config_modulos', '/scales': 'config_modulos', '/tax-rates': 'config_modulos', '/types-of-service': 'config_modulos', '/subscription': 'config_modulos', '/config_factura': 'config_factura', '/admin-desarrollador': 'admin_desarrollador', '/asistente-llamadas': 'asistente_llamadas',
    '/compras-por-producto': 'compras_por_producto', '/ventas-por-producto': 'ventas_por_producto', '/cobro-de-ventas': 'cobro_de_ventas', '/restaurante/mapa': 'restaurante', '/restaurante/pedidos': 'restaurante', '/restaurante/delivery': 'restaurante', '/restaurante/delivery/configuracion': 'restaurante', '/restaurante/cocina-pro': 'restaurante', '/restaurante/historial': 'restaurante', '/restaurante/configuracion': 'restaurante', '/restaurante/pos': 'restaurante', '/restaurante/estaciones': 'restaurante', '/restaurante/mesas': 'restaurante', '/restaurante/catalogos': 'restaurante', '/repartidor/entregas': 'repartidor_entregas', '/soporte': 'soporte_repartidor',
    '/informes/compras-ventas': 'informes_micdepos', '/informes/iva': 'informes_operativos', '/informes/rg-90': 'informes_micdepos', '/informes/clientes-proveedores': 'informes_micdepos', '/informes/grupos-clientes': 'informes_micdepos', '/informes/stock': 'informes_operativos', '/informes/vencimientos': 'informes_operativos', '/informes/ajustes': 'informes_operativos', '/informes/productos-mas-vendidos': 'informes_micdepos', '/informes/detalle-articulo': 'informes_micdepos', '/informes/pagos-compras': 'informes_micdepos', '/informes/gastos': 'informes_operativos', '/informes/actividad': 'informes_micdepos',
  };
  const PermittedLink = ({ to, ...props }) => {
    const path = typeof to === 'string' ? to.split('?')[0] : '';
    const view = path.startsWith('/restaurante/') ? 'restaurante' : vistaPorRuta[path];
    return view && puedeVerVista(view) ? <RouterLink to={to} {...props} /> : null;
  };

  // Este permiso oculta módulos no seleccionados; los otros permisos marcados siguen vigentes.
  const soloPOS = !esAdmin && !!permisosRol?.ventas_pos?.['Solo Punto de Venta (bloquea todo lo demás)'];
  const obtenerVistaInicialPermitida = () => {
    if (soloPOS) return 'pos';
    if (initialView !== 'pos' && puedeVerVista(initialView)) return initialView;

    const vistasAlternativas = [
      'catalogo', 'clientes', 'proveedores', 'compras', 'gastos', 'ot',
      'todas_ventas', 'cobros', 'cotizaciones', 'pedidos', 'restaurante',
      'repartidor_entregas', 'soporte_repartidor', 'cajas', 'ganancias_perdidas',
      'informes_operativos', 'informes_micdepos', 'usuarios', 'roles', 'config_empresa',
    ];
    return vistasAlternativas.find(puedeVerVista)
      || (puedeVerVista('pos') ? 'pos' : 'inicio');
  };

  // Estados de navegación y control de caja
  const location = useLocation();
  const navigate = useNavigate();
  const [vistaActiva, setVistaActiva] = useState(soloPOS ? 'pos' : initialView);
  const [pestanaRepartidor, setPestanaRepartidor] = useState('inicio');
  const [menuExpandido, setMenuExpandido] = useState('ventas');
  const [cajaActual, setCajaActual] = useState(null);
  const [cargandoCaja, setCargandoCaja] = useState(true);
  const [reporteCierre, setReporteCierre] = useState(null);
  const [refreshInicio, setRefreshInicio] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [cargandoNavegacion, setCargandoNavegacion] = useState(false);
  const timeoutNavegacionRef = useRef(null);
  const [guiaVisible, setGuiaVisible] = useState(false);

  // Navega a cualquier vista y fuerza que se recargue de cero, incluso si ya estabas ahí
  const irA = (vista, pathname) => {
    window.clearTimeout(timeoutNavegacionRef.current);
    setCargandoNavegacion(true);
    timeoutNavegacionRef.current = window.setTimeout(() => {
      setCargandoNavegacion(false);
      timeoutNavegacionRef.current = null;
    }, 700);
    setVistaActiva(vista);
    setRefreshKey((k) => k + 1);
    setMenuMovilAbierto(false); // Cierra el menú móvil al navegar
    if (pathname) navigate(pathname, { replace: true });
  };
  useEffect(() => () => window.clearTimeout(timeoutNavegacionRef.current), []);
  const [sidebarColapsado, setSidebarColapsado] = useState(false);
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [configuracionesMovilAbiertas, setConfiguracionesMovilAbiertas] = useState(false);
  const [menuCuentaAbierto, setMenuCuentaAbierto] = useState(false);
  const [menuAccionesAbierto, setMenuAccionesAbierto] = useState(false);
  const [menuAlertasAbierto, setMenuAlertasAbierto] = useState(false);
  const [accionInicio, setAccionInicio] = useState(null);
  const [fechaHora, setFechaHora] = useState(new Date());

  const tituloModulo = ({
    inicio: t('home'),
    pos: t('pos'),
    reporte_cierre: 'Cierre',
    nuevo_gasto: 'Gasto',
    compras: t('purchases'),
    agregar_compra: t('addPurchase'),
    gastos: t('expenses'),
    agregar_gasto: t('addExpense'),
    categorias_gastos: t('expenseCategories'),
    devoluciones_compra: t('purchaseReturns'),
    cobros: t('pendingOrders'),
    catalogo: t('products'),
    catalogo_qr: 'Catálogo QR',
    restaurante: 'Restaurante',
    repartidor_entregas: 'Mis entregas',
    soporte_repartidor: 'Soporte',
    stock_history: 'Historial de existencias',
    transferencias_stock: 'Transferencias de stock',
    ajustes_stock: 'Control de stock',
    agregar_producto: t('addProduct'),
    importar_productos: 'Importar productos',
    importar_contactos: 'Importar contactos',
    imprimir_etiquetas: 'Imprimir etiquetas',
    importar_stock_inicial: 'Importar stock inicial',
    grupos_precios_venta: 'Grupo de precios de venta',
    garantias_productos: 'Garantías',
    marcas: t('brands'),
    categorias: t('categories'),
    unidades: t('units'),
    clientes: t('customers'),
    proveedores: t('suppliers'),
    grupos_clientes: t('customerGroups'),
    caja_registradora: t('cashRegister'),
    ganancias_perdidas: t('profitLoss'),
    usuarios: t('users'),
    roles: t('roles'),
    config_empresa: t('companySettings'),
    config_factura: t('invoiceSettings'),
    config_modulos: t('settings'),
    admin_desarrollador: 'Panel de desarrollador',
    asistente_llamadas: 'Asistente de llamadas',
    ubicaciones_comerciales: t('commercialLocations'),
    todas_ventas: t('allSales'),
    descuentos_ventas: 'Descuentos',
    devoluciones_ventas: 'Devoluciones de venta',
    importar_ventas: 'Importar ventas',
    cajas: t('cashBank'),
    informe_caja_pago: t('paymentReport'),
    ventas_por_producto: t('salesByProduct'),
    compras_por_producto: t('purchasesByProduct'),
    cobro_de_ventas: t('salesCollections'),
    vendedores_comisiones: t('sellersCommissions'),
    ventas_por_personal: 'Ventas por personal',
    pedidos: 'Pedidos',
    informes_operativos: 'Informes operativos',
    informes_micdepos: t('reports'),
    fabricacion: 'Fabricación',
    variaciones_productos: 'Variaciones de productos',
    cotizaciones: 'Presupuestos y cotizaciones',
    envios: 'Envíos',
    remisiones_electronicas: 'Remisiones electrónicas',
    flujo_fondos: 'Flujo de fondos',
    mesa_cambios: 'Mesa de Cambios',
    plantillas_notificacion: 'Plantillas de notificación',
    ot: t('workOrders'),
  })[vistaActiva] || 'GDA POS';
  const nombreEmpresa = perfilUsuario?.empresas?.nombre || empresaInfo.nombre;

  useEffect(() => {
    const ruta = location.pathname.toLowerCase();
    const titulosRuta = {
      '/invoice-schemes': 'Esquemas de facturación',
      '/barcodes': 'Configuración de códigos de barras',
      '/printers': 'Impresoras de tickets',
      '/scales': 'Configuración de balanzas',
      '/tax-rates': 'Tasas de impuestos',
      '/types-of-service': 'Tipos de servicio',
      '/subscription': 'Suscripción',
      '/informes/stock': 'Informe de stock',
      '/informes/deudas': 'Informe de deudas',
      '/informes/gastos': 'Informe de gastos',
      '/informes/iva': 'Informe de IVA',
      '/informes/vencimientos': 'Informe de vencimientos',
      '/informes/ajustes': 'Informe de ajustes',
    };
    const titulo = titulosRuta[ruta] || tituloModulo;
    document.title = nombreEmpresa ? `${titulo} - ${nombreEmpresa}` : `${titulo} - GDA POS`;
  }, [location.pathname, nombreEmpresa, tituloModulo]);

  useEffect(() => {
    const intervalo = setInterval(() => setFechaHora(new Date()), 30000);
    return () => clearInterval(intervalo);
  }, []);

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
  };

  const abrirAccionInicio = (accion) => {
    setAccionInicio({ tipo: accion, id: Date.now() });
    irA('inicio', '/');
  };

  const posPantallaCompleta = vistaActiva === 'pos' && !!cajaActual;
  const restaurantePosPantallaCompleta = location.pathname === '/restaurante/pos';

  useEffect(() => {
    let activo = true;
    const recuperarCajaAbierta = async () => {
      setCargandoCaja(true);
      const empresaId = empresaInfo?.id || perfilUsuario?.empresa_id || perfilUsuario?.empresas?.id;
      if (!empresaId) {
        if (activo) setCargandoCaja(false);
        return;
      }

      const nombreUsuario = [perfilUsuario?.nombre, perfilUsuario?.apellido].filter(Boolean).join(' ').trim()
        || perfilUsuario?.nombre_usuario || perfilUsuario?.email || 'Usuario sin nombre';
      const usuarioId = perfilUsuario?.auth_user_id || null;
      let consulta = supabase
        .from('caja_registros')
        .select('*')
        .eq('empresa_id', empresaId)
        .eq('estado', 'Abierta')
        .order('fecha_apertura', { ascending: false })
        .limit(10);

      if (!usuarioVeTodas && ubicacionUsuarioId) {
        consulta = consulta.eq('ubicacion_id', ubicacionUsuarioId);
      }

      const { data, error } = await consulta;
      if (!activo) return;
      if (error && error.code !== '42P01') {
        console.error('Error al recuperar la caja abierta:', error.message);
      } else {
        const cajaDelUsuario = (data || []).find((caja) => {
          const mismaUbicacion = String(caja.ubicacion_id) === String(ubicacionUsuarioId)
            || (usuarioVeTodas && !!caja.ubicacion_id);
          const mismoUsuario = usuarioId
            ? caja.usuario_id === usuarioId
              || caja.usuario === nombreUsuario
              || caja.usuario === perfilUsuario?.nombre_usuario
            : caja.usuario === nombreUsuario || caja.usuario === perfilUsuario?.nombre_usuario;
          return mismaUbicacion && mismoUsuario;
        });
        setCajaActual(cajaDelUsuario || null);
      }
      setCargandoCaja(false);
    };

    recuperarCajaAbierta();
    return () => { activo = false; };
  }, [perfilUsuario, empresaInfo?.id, ubicacionUsuarioId, usuarioVeTodas]);

  const irAInicio = () => {
    const vistaDestino = obtenerVistaInicialPermitida();
    if (vistaDestino === 'inicio') setRefreshInicio((prev) => prev + 1);
    irA(vistaDestino, '/');
  };

  // Si el sidebar está colapsado y el usuario abre un submenú, expandimos primero
  const toggleMenu = (menu) => {
    if (sidebarColapsado) setSidebarColapsado(false);
    setMenuExpandido((actual) => actual === menu ? null : menu);
  };

  const acentoSubmenu = (menu) => ({
    usuarios: '#7C7CFA', contactos: '#74AA9C', productos: '#00B6FF',
    compras: '#D97757', ventas: '#74AA9C', transferencias_stock: '#00B6FF',
    control_stock: '#00B6FF', gastos: '#D97757', caja_banco: '#74AA9C',
    informes: '#7C7CFA', restaurante: '#D97757', configuraciones: '#8b9099',
  })[menu] || '#245a81';

  const estiloSubmenu = (menu) => ({
    '--module-accent': acentoSubmenu(menu),
    // El menú vive dentro de una columna flex con scroll. Evitar flex-shrink
    // impide que el navegador aplaste el submenú hasta dejar visible una sola fila.
    maxHeight: menuExpandido === menu ? '1400px' : '0px',
    opacity: menuExpandido === menu ? 1 : 0,
    transform: 'none',
    overflow: 'hidden',
    flexShrink: 0,
    margin: menuExpandido === menu ? '3px 7px 7px' : '0 7px',
    transition: 'max-height 300ms cubic-bezier(.22,1,.36,1), opacity 180ms ease, margin 260ms ease',
    pointerEvents: menuExpandido === menu ? 'auto' : 'none',
  });


  useEffect(() => {
    const path = location.pathname.toLowerCase();
    if (esDesarrollador && (path === '/' || path === '')) {
      setVistaActiva('admin_desarrollador');
      return;
    }

    if (path === '/restaurante' || path.startsWith('/restaurante/')) {
      setVistaActiva('restaurante');
      setMenuExpandido('restaurante');
      return;
    }

    if (path.startsWith('/stock-history/')) {
      setVistaActiva('stock_history');
      return;
    }
    if (path.startsWith('/transferencias-stock')) {
      setVistaActiva('transferencias_stock');
      setMenuExpandido('transferencias_stock');
      return;
    }
    if (path.startsWith('/control-stock') || path.startsWith('/ajustes-stock')) {
      setVistaActiva('ajustes_stock');
      setMenuExpandido('control_stock');
      return;
    }
    if (path.startsWith('/fabricacion')) {
      setVistaActiva('fabricacion');
      setMenuExpandido('fabricacion');
      return;
    }
    if (path.startsWith('/informes/')) {
      const informePath = path.split('/')[2];
      const informesOperativos = ['stock', 'deudas', 'gastos', 'iva', 'vencimientos', 'ajustes'];
      setVistaActiva(informesOperativos.includes(informePath) ? 'informes_operativos' : 'informes_micdepos');
      setMenuExpandido('informes');
      return;
    }

    switch (path) {
      case '/':
        setVistaActiva(puedeVerVista(initialView) ? initialView : obtenerVistaInicialPermitida());
        break;
      case '/ot':
        setVistaActiva('ot');
        break;
      case '/configuracion':
      case '/config_empresa':
        setVistaActiva('config_empresa');
        break;
      case '/config_factura':
      case '/facturacion_electronica':
        setVistaActiva('config_factura');
        break;
      case '/configuracion/modulos':
        setVistaActiva('config_modulos');
        break;
      case '/invoice-schemes':
        setVistaActiva('config_modulos');
        break;
      case '/barcodes':
        setVistaActiva('config_modulos');
        break;
      case '/printers':
        setVistaActiva('config_modulos');
        break;
      case '/scales':
        setVistaActiva('config_modulos');
        break;
      case '/tax-rates':
        setVistaActiva('config_modulos');
        break;
      case '/types-of-service':
        setVistaActiva('config_modulos');
        break;
      case '/subscription':
        setVistaActiva('config_modulos');
        break;
      case '/admin-desarrollador':
        setVistaActiva('admin_desarrollador');
        break;
      case '/asistente-llamadas':
        setVistaActiva('asistente_llamadas');
        break;
      case '/ubicaciones':
      case '/ubicaciones_comerciales':
        setVistaActiva('ubicaciones_comerciales');
        break;
      case '/ventas':
      case '/todas_ventas':
        setVistaActiva('todas_ventas');
        break;
      case '/pos':
      case '/punto-venta':
        setVistaActiva('pos');
        setMenuExpandido('ventas');
        break;
      case '/compras':
        setVistaActiva('compras');
        break;
      case '/compras/agregar':
      case '/agregar_compra':
        setVistaActiva('agregar_compra');
        break;
      case '/gastos':
        setVistaActiva('gastos');
        break;
      case '/gastos/agregar':
      case '/agregar_gasto':
        setVistaActiva('agregar_gasto');
        break;
      case '/categorias_gastos':
      case '/gastos/categorias':
        setVistaActiva('categorias_gastos');
        break;
      case '/devoluciones_compra':
        setVistaActiva('devoluciones_compra');
        break;
      case '/descuentos':
        setVistaActiva('descuentos_ventas');
        break;
      case '/devoluciones-ventas':
        setVistaActiva('devoluciones_ventas');
        break;
      case '/importar-ventas':
        setVistaActiva('importar_ventas');
        break;
      case '/clientes':
        setVistaActiva('clientes');
        break;
      case '/proveedores':
        setVistaActiva('proveedores');
        break;
      case '/grupos_clientes':
        setVistaActiva('grupos_clientes');
        break;
      case '/cobros':
        setVistaActiva('cobros');
        break;
      case '/catalogo':
        setVistaActiva('catalogo');
        break;
      case '/productos/precio-grupo':
        setVistaActiva('precio_grupo_producto');
        setMenuExpandido('productos');
        break;
      case '/catalogo-qr':
        setVistaActiva('catalogo_qr');
        break;
      case '/stock-history':
        setVistaActiva('stock_history');
        break;
      case '/transferencias-stock':
        setVistaActiva('transferencias_stock');
        break;
      case '/ajustes-stock':
        setVistaActiva('ajustes_stock');
        break;
      case '/control-stock':
      case '/control-stock/nuevo':
      case '/ajustes-stock/nuevo':
        setVistaActiva('ajustes_stock');
        setMenuExpandido('control_stock');
        break;
      case '/importar-productos':
        setVistaActiva('importar_productos');
        break;
      case '/importar-contactos':
        setVistaActiva('importar_contactos');
        break;
      case '/plantillas-notificacion':
        setVistaActiva('plantillas_notificacion');
        break;
      case '/presupuestos':
        setVistaActiva('cotizaciones');
        break;
      case '/mesa-cambios':
      case '/central-exchange-rates':
        setVistaActiva('mesa_cambios');
        setMenuExpandido('caja_banco');
        break;
      case '/envios':
      case '/shipments':
      case '/entregas':
        setVistaActiva('envios');
        break;
      case '/repartidor/entregas':
        setVistaActiva('repartidor_entregas');
        break;
      case '/soporte':
        setVistaActiva('soporte_repartidor');
        break;
      case '/remisiones-electronicas':
      case '/remisiones':
        setVistaActiva('remisiones_electronicas');
        break;
      case '/variaciones-productos':
        setVistaActiva('variaciones_productos');
        setMenuExpandido('productos');
        break;
      case '/imprimir-etiquetas':
        setVistaActiva('imprimir_etiquetas');
        setMenuExpandido('productos');
        break;
      case '/importar-stock-inicial':
        setVistaActiva('importar_stock_inicial');
        setMenuExpandido('productos');
        break;
      case '/grupos-precios-venta':
        setVistaActiva('grupos_precios_venta');
        setMenuExpandido('productos');
        break;
      case '/garantias':
        setVistaActiva('garantias_productos');
        setMenuExpandido('productos');
        break;
      case '/agregar_producto':
        setVistaActiva('agregar_producto');
        break;
      case '/marcas':
        setVistaActiva('marcas');
        break;
      case '/categorias':
        setVistaActiva('categorias');
        break;
      case '/unidades':
        setVistaActiva('unidades');
        break;
      case '/usuarios':
        setVistaActiva('usuarios');
        break;
      case '/roles':
        setVistaActiva('roles');
        break;
      case '/caja_registradora':
      case '/caja-registradora':
        setVistaActiva('caja_registradora');
        setMenuExpandido('informes');
        break;
      case '/cajas':
      case '/caja_banco':
        setVistaActiva('cajas');
        break;
      case '/informe-caja-pago':
      case '/informe_caja_pago':
        setVistaActiva('informe_caja_pago');
        break;
      case '/ventas-por-producto':
      case '/ventas_por_producto':
        setVistaActiva('ventas_por_producto');
        setMenuExpandido('informes');
        break;
      case '/compras-por-producto':
      case '/compras_por_producto':
        setVistaActiva('compras_por_producto');
        setMenuExpandido('informes');
        break;
      case '/cobro-de-ventas':
      case '/cobro_de_ventas':
        setVistaActiva('cobro_de_ventas');
        setMenuExpandido('informes');
        break;
      case '/ganancias_perdidas':
      case '/ganancias-perdidas':
        setVistaActiva('ganancias_perdidas');
        setMenuExpandido('informes');
        break;
      case '/vendedores-comisiones':
      case '/vendedores_comisiones':
        setVistaActiva('vendedores_comisiones');
        setMenuExpandido('informes');
        break;
      case '/ventas-por-personal':
      case '/ventas_por_personal':
        setVistaActiva('ventas_por_personal');
        setMenuExpandido('informes');
        break;
      case '/pedidos':
        setVistaActiva('pedidos');
        break;
      case '/informes-operativos':
        setVistaActiva('informes_operativos');
        setMenuExpandido('informes');
        break;
      case '/flujo-fondos':
      case '/flujo_fondos':
        setVistaActiva('flujo_fondos');
        setMenuExpandido('informes');
        break;
      default:
        setVistaActiva(initialView);
        break;
    }
  }, [location.pathname, initialView, soloPOS, esDesarrollador, permisosRol, esRepartidorHabilitado]);

  // 2. ENRUTADOR DE VISTAS (Aquí se decide qué se dibuja a la derecha)
  const renderizarVista = () => {
    if (!puedeVerVista(vistaActiva)) {
      return (
        <div className="bg-white rounded-xl border border-red-100 p-8 text-center shadow-sm">
          <h2 className="text-lg font-bold text-gray-800">{t('restrictedAccess')}</h2>
          <p className="text-sm text-gray-500 mt-2">{t('noModulePermission')}</p>
          <button onClick={irAInicio} className="mt-4 bg-orange-500 text-white rounded px-4 py-2 text-sm font-bold">{t('backHome')}</button>
        </div>
      );
    }

    switch (vistaActiva) {
      case 'inicio':
        return <Inicio key={refreshInicio} perfilUsuario={perfilUsuario} accionInicial={accionInicio} />;

      case 'ot':
        return <OT key={refreshKey} perfilUsuario={perfilUsuario} />;

      case 'config_empresa':
        return <ConfiguracionEmpresa perfilUsuario={perfilUsuario} />;

      case 'config_factura':
        return <ConfiguracionFacturaElectronica />;

      case 'config_modulos':
        return <ConfiguracionModulos key={location.pathname} perfilUsuario={perfilUsuario} initialSection={{ '/configuracion/modulos':'facturas', '/invoice-schemes':'facturas', '/barcodes':'barcodes', '/printers':'printers', '/scales':'scales', '/tax-rates':'taxes', '/types-of-service':'services', '/subscription':'suscripcion' }[location.pathname.toLowerCase()] || 'facturas'} />;

      case 'admin_desarrollador':
        return <PanelDesarrollador />;

      case 'asistente_llamadas':
        return <AsistenteLlamadas />;

      case 'ubicaciones_comerciales':
        return <UbicacionesComerciales />;

      case 'todas_ventas':
        return <TodasLasVentas perfilUsuario={perfilUsuario} />;

      case 'descuentos_ventas':
        return <DescuentosVentas perfilUsuario={perfilUsuario} />;

      case 'devoluciones_ventas':
        return <DevolucionesVentas perfilUsuario={perfilUsuario} />;

      case 'importar_ventas':
        return <ImportarVentas perfilUsuario={perfilUsuario} />;

      case 'devoluciones_compra':
        return <DevolucionesCompras perfilUsuario={perfilUsuario} />;

      case 'pos':
        // Validación exclusiva: Si la caja está cerrada, obliga a abrirla antes del POS
        if (cargandoCaja) {
          return <div className="p-10 text-center text-gray-500 font-bold">{t('checkingOpenRegister')}</div>;
        }
        if (!cajaActual) {
          return <AbrirCaja onCajaAbierta={(caja) => setCajaActual(caja)} perfilUsuario={perfilUsuario} />;
        }
        return (
          <PuntoDeVenta
            cajaInfo={cajaActual}
            session={session}
            perfilUsuario={perfilUsuario}
            pedidoRestauranteInicial={location.state?.pedidoRestaurante || null}
            pedidoDeliveryInicial={location.state?.pedidoDelivery || null}
            onPedidoRestauranteImportado={() => navigate(location.pathname, { replace: true, state: null })}
            onVolver={obtenerVistaInicialPermitida() === 'pos' ? null : irAInicio}
            onAbrirGuia={() => setGuiaVisible(true)}
            onSolicitarCierre={(reporte) => {
              setReporteCierre(reporte);
              setCajaActual(null);
              // Invalidar el caché de Inicio para que al volver muestre la caja ya cerrada
              setRefreshInicio((prev) => prev + 1);
              setVistaActiva('reporte_cierre');
            }}
            onNuevoGasto={() => setVistaActiva('nuevo_gasto')}
          />
        );
      case 'reporte_cierre':
        return (
          <ReporteCierreCaja
            reporte={reporteCierre}
            onVolver={irAInicio}
          />
        );
      case 'nuevo_gasto':
        return (
          <NuevoGasto
            onGastoCreado={() => setVistaActiva('pos')}
          />
        );

      case 'catalogo':
        return <ListaProductos />;

      case 'precio_grupo_producto':
        return (
          <EditorPreciosGrupoProducto
            key={location.key}
            producto={location.state?.producto || null}
            onClose={() => irA('catalogo', '/catalogo')}
          />
        );

      case 'catalogo_qr':
        return <CatalogoQR key={refreshKey} initialSection={new URLSearchParams(location.search).get('seccion') || 'catalogos'} />;

      case 'stock_history':
        return <HistorialExistencias key={refreshKey} />;

      case 'agregar_producto':
        return (
          <AgregarProducto
            onGuardado={() => setVistaActiva('catalogo')}
            onCancelar={() => setVistaActiva('catalogo')}
          />
        );

      case 'marcas':
        return <Marcas />;

      case 'categorias':
        return <Categorias />;

      case 'unidades':
        return <Unidades />;

      case 'imprimir_etiquetas':
        return <ImprimirEtiquetasProductos key={refreshKey} />;

      case 'importar_stock_inicial':
        return <ImportarStockInicial key={refreshKey} />;

      case 'grupos_precios_venta':
        return <GruposPreciosVenta key={refreshKey} />;

      case 'garantias_productos':
        return <GarantiasProductos key={refreshKey} />;

      case 'usuarios':
        return <Usuarios />;

      case 'roles':
        return <Roles />;

      case 'compras':
        return <GestorCompras />;

      case 'agregar_compra':
        return <GestorCompras vistaInicial="agregar" />;

      case 'gastos':
        return <Gastos />;

      case 'agregar_gasto':
        return <Gastos vistaInicial="agregar" />;

      case 'categorias_gastos':
        return <CategoriasGastos />;

      case 'clientes':
        return <Clientes />;

      case 'proveedores':
        return <Proveedores />;

      case 'grupos_clientes':
        return <GruposClientes />;

      case 'cobros':
        return <CuentasPorCobrar />;

      case 'caja_registradora':
        return <CajaRegistradora />;

      case 'ganancias_perdidas':
        return <GananciasPerdidas />;

      case 'cajas':
        return <ListaCajas perfilUsuario={perfilUsuario} />;

      case 'informe_caja_pago':
        return <InformeCajaPago perfilUsuario={perfilUsuario} />;

      case 'ventas_por_producto':
        return <VentasPorProducto perfilUsuario={perfilUsuario} />;

      case 'compras_por_producto':
        return <ComprasPorProducto />;

      case 'cobro_de_ventas':
        return <CobroDeVentas perfilUsuario={perfilUsuario} />;

      case 'vendedores_comisiones':
        return <VendedoresComisiones />;

      case 'ventas_por_personal':
        return <VentasPorPersonal />;

      case 'flujo_fondos':
        return <FlujoFondos key={refreshKey} />;

      case 'mesa_cambios':
        return <MesaCambios key={refreshKey} />;

      case 'pedidos':
        return <Pedidos />;

      case 'restaurante': {
        const partesRestaurante = location.pathname.split('/').filter(Boolean);
        const sectionRestaurante = partesRestaurante[1] === 'pedidos-web' ? 'pos' : partesRestaurante[1] || 'mapa';
        if (sectionRestaurante === 'mesas') return <RestauranteMesas key={`${refreshKey}-mesas`} />;
        if (sectionRestaurante === 'catalogos') return <CatalogoQR key={`${refreshKey}-catalogos`} initialSection="catalogos" modoRestaurante />;
        return <Restaurante
          key={location.pathname}
          section={sectionRestaurante}
          deliveryView={partesRestaurante[2] === 'configuracion' ? 'configuracion' : 'completo'}
          cajaInfo={cajaActual}
          cajaCargando={cargandoCaja}
          session={session}
          perfilUsuario={perfilUsuario}
          onCajaAbierta={(caja) => setCajaActual(caja)}
          onCierreCaja={() => {
            setCajaActual(null);
            setRefreshInicio((prev) => prev + 1);
          }}
          onAbrirGuia={() => setGuiaVisible(true)}
        />;
      }

      case 'repartidor_entregas':
        return <RepartidorEntregas perfilUsuario={perfilUsuario} seccionActiva={pestanaRepartidor} onSeccionChange={setPestanaRepartidor} />;

      case 'informes_operativos':
        return <InformesOperativos key={location.pathname} initialReport={location.pathname.startsWith('/informes/') ? location.pathname.split('/')[2] : 'stock'} hideNavigation />;

      case 'informes_micdepos':
        return <InformesMicdepos key={location.pathname} initialReport={location.pathname.split('/')[2] || 'compras-ventas'} hideNavigation />;

      case 'transferencias_stock':
        return <TransferenciasStock />;

      case 'ajustes_stock':
        return <AjustesStock key={`${refreshKey}-${location.pathname}`} initialCreate={location.pathname.endsWith('/nuevo')} />;

      case 'importar_productos':
        return <ImportarDatos tipo="productos" />;

      case 'importar_contactos':
        return <ImportarDatos tipo="contactos" />;

      case 'fabricacion':
        return <Fabricacion key={refreshKey} initialTab={location.pathname.split('/')[2] || 'recetas'} perfilUsuario={perfilUsuario} />;

      case 'plantillas_notificacion':
        return <PlantillasNotificacion key={refreshKey} />;

      case 'soporte_repartidor':
        return <SoporteRepartidor onVolver={() => irA('repartidor_entregas', '/repartidor/entregas')} />;

      case 'variaciones_productos':
        return <VariacionesProductos key={refreshKey} />;

      case 'cotizaciones':
        return <Cotizaciones key={refreshKey} />;

      case 'envios':
        return <Envios key={refreshKey} />;

      case 'remisiones_electronicas':
        return <RemisionesElectronicas key={refreshKey} perfilUsuario={perfilUsuario} session={session} />;

      default:
        return <GraficosDashboard />;
    }
  };

  // Estilos de los botones del Sidebar
  const estiloBotonSimple = (vista) => `
    pypos-nav-item group relative w-full min-h-[42px] text-left text-[14px] font-semibold tracking-[0.01em] transition-colors duration-150 flex items-center gap-3 overflow-hidden
    ${sidebarColapsado ? 'justify-center px-2 mx-1.5 rounded-xl' : 'justify-start px-3 py-2.5 mx-2 rounded-xl'}
    ${vistaActiva === vista
      ? 'pypos-nav-active text-[#245a81] border-l-2 border-[#245a81]'
      : 'pypos-nav-inactive text-slate-600 hover:text-[#245a81]'}
  `;

  const estiloBotonDesplegable = (menuName) => `
    pypos-nav-item pypos-module-button pypos-module-${menuName} group relative w-full min-h-[42px] text-left text-[14px] font-semibold tracking-[0.01em] transition-colors duration-150 flex items-center justify-between overflow-hidden
    ${sidebarColapsado ? 'justify-center px-2 mx-1.5 rounded-xl' : 'px-3 py-2.5 mx-2 rounded-xl'}
    ${menuExpandido === menuName
      ? 'pypos-nav-active text-[#245a81] border-l-2 border-[#245a81]'
      : 'pypos-nav-inactive text-slate-600 hover:text-[#245a81]'}
  `;

  const indicadorDesplegable = (menuName) => (
    <span className="ml-auto inline-flex shrink-0 items-center text-slate-500 transition-colors duration-200 group-hover:text-[#ff4d00]">
      <ChevronDown
        size={14}
        strokeWidth={2}
        aria-hidden="true"
        className={`transform-gpu transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuExpandido === menuName ? 'rotate-180 scale-[1.04]' : 'rotate-0 scale-100'}`}
      />
    </span>
  );

  const estiloSubItem = (vista, ruta) => `
    w-full text-left pl-6 pr-3 py-2 text-[13px] font-medium transition-colors duration-200 flex items-center gap-2 rounded-none mx-0 border-0
    ${(ruta ? location.pathname === ruta || (ruta === '/informes/stock' && location.pathname === '/informes-operativos') : vistaActiva === vista)
      ? 'text-[#245a81] font-semibold bg-white border-l-2 border-[#245a81]'
      : 'text-slate-600 hover:text-[#245a81] hover:bg-white/70'}
  `;

  const esRepartidorEnEntregas = esRepartidorHabilitado && vistaActiva === 'repartidor_entregas' && !esAdminDelivery;
  const mobileNavKeys = esRepartidorEnEntregas
    ? ['inicio', 'mapa', 'pedidos', 'perfil']
    : esRepartidorHabilitado ? ['repartidor_entregas', 'logout']
    : [
        puedeVerVista('pos') ? 'pos' : null,
        puedeVerVista('catalogo') ? 'catalogo' : null,
        puedeVerVista('cajas') ? 'cajas' : null,
        puedeVerVista('clientes') ? 'clientes' : null,
        puedeVerVista('ganancias_perdidas') ? 'ganancias_perdidas' : null,
      ].filter(Boolean);
  const mobileNavActiveKey = esRepartidorEnEntregas
    ? pestanaRepartidor
    : esRepartidorHabilitado ? (vistaActiva === 'repartidor_entregas' ? 'repartidor_entregas' : 'logout')
    : (mobileNavKeys.includes(vistaActiva) ? vistaActiva : mobileNavKeys[0]);

  return (
    <div className="pypos-shell flex h-screen bg-[var(--ui-canvas)] font-sans flex-col md:flex-row overflow-hidden">

      {cargandoNavegacion && (
        <div className="gda-navigation-progress" role="progressbar" aria-label="Cargando módulo" aria-valuetext="Cargando módulo" />
      )}

      {/* Overlay para móvil */}
      {menuMovilAbierto && !posPantallaCompleta && (
        <div
          className="fixed inset-0 bg-black/50 z-20 md:hidden"
          onClick={() => setMenuMovilAbierto(false)}
        />
      )}

      {!posPantallaCompleta && menuMovilAbierto && (
        <aside className="fixed inset-y-0 left-0 z-30 w-[79vw] max-w-[570px] bg-white shadow-2xl flex flex-col md:hidden overflow-hidden">
          <div className="bg-[#eaf3fa] px-8 pt-8 pb-7 flex items-center gap-5 shrink-0">
            <div className="w-[74px] h-[74px] rounded-full bg-[#f46b21] text-white flex items-center justify-center text-3xl font-bold">
              {(perfilUsuario?.empresas?.nombre || 'G').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[24px] leading-tight font-bold text-[#171717] truncate">
                {perfilUsuario?.empresas?.nombre || 'GDA Repuesto'}
              </h2>
              <p className="text-[20px] text-[#777] mt-1 truncate">CDEpos</p>
            </div>
            <span className="bg-[#f46b21] text-white rounded-full px-4 py-2 text-base font-bold">
              {perfilUsuario?.roles?.nombre || 'admin'}
            </span>
          </div>

          <nav className="scrollbar-none flex-1 overflow-y-auto py-3">
            {esRepartidorHabilitado ? (
              <div className="space-y-1 px-2">
                <button type="button" onClick={() => { setPestanaRepartidor('inicio'); irA('repartidor_entregas', '/repartidor/entregas'); }} className="w-full min-h-[74px] px-6 flex items-center gap-5 rounded-xl text-left text-[20px] font-semibold text-slate-800 hover:bg-orange-50">
                  <Truck size={30} strokeWidth={2.1} className="shrink-0" />
                  <span>Mis pedidos</span>
                </button>
                <button type="button" onClick={() => irA('soporte_repartidor', '/soporte')} className="w-full min-h-[74px] px-6 flex items-center gap-5 rounded-xl text-left text-[20px] font-semibold text-slate-800 hover:bg-orange-50">
                  <CircleHelp size={30} strokeWidth={2.1} className="shrink-0" />
                  <span>Soporte</span>
                </button>
                <button type="button" onClick={() => irA('plantillas_notificacion', '/plantillas-notificacion')} className="w-full min-h-[74px] px-6 flex items-center gap-5 rounded-xl text-left text-[20px] font-semibold text-slate-800 hover:bg-orange-50">
                  <Mail size={30} strokeWidth={2.1} className="shrink-0" />
                  <span>Plantillas de notificación</span>
                </button>
                <button type="button" onClick={cerrarSesion} className="w-full min-h-[74px] px-6 flex items-center gap-5 rounded-xl text-left text-[20px] font-semibold text-red-600 hover:bg-red-50">
                  <LogOut size={30} strokeWidth={2.1} className="shrink-0" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            ) : <>
            <button
              type="button"
              onClick={() => irA('plantillas_notificacion', '/plantillas-notificacion')}
              className="w-full min-h-[74px] px-8 flex items-center gap-6 text-left text-[21px] tracking-wide text-[#202020] hover:bg-[#fff5f0]"
            >
              <Mail size={32} strokeWidth={2.1} className="shrink-0" />
              <span>Plantillas de notificaciones</span>
            </button>
            <div className="border-b border-[#e5e5e5] mb-2 pb-2">
              <button
                type="button"
                onClick={() => setConfiguracionesMovilAbiertas((abiertas) => !abiertas)}
                className="w-full min-h-[74px] px-8 flex items-center gap-6 text-left text-[21px] tracking-wide text-[#202020] hover:bg-[#fff5f0]"
                aria-expanded={configuracionesMovilAbiertas}
                aria-controls="configuraciones-menu-movil"
              >
                <Settings size={32} strokeWidth={2.1} className="shrink-0" />
                <span className="flex-1">Configuraciones</span>
                <ChevronLeft size={22} className={`transition-transform ${configuracionesMovilAbiertas ? '-rotate-90' : ''}`} />
              </button>
              {configuracionesMovilAbiertas && (
                <div id="configuraciones-menu-movil" className="mx-6 mb-3 border-l-2 border-orange-400 bg-slate-50 py-1">
                  <button type="button" onClick={() => irA('config_empresa', '/config_empresa')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                    → Configuración de la empresa
                  </button>
                    <button type="button" onClick={() => irA('ubicaciones_comerciales', '/ubicaciones_comerciales')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Ubicaciones comerciales
                    </button>
                    <button type="button" onClick={() => irA('config_modulos', '/invoice-schemes')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Configuración de factura
                    </button>
                    <button type="button" onClick={() => irA('config_modulos', '/barcodes')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Códigos de barras
                    </button>
                    <button type="button" onClick={() => irA('config_modulos', '/printers')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Impresoras de tickets
                    </button>
                    <button type="button" onClick={() => irA('config_modulos', '/scales')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Balanzas de red
                    </button>
                    <button type="button" onClick={() => irA('config_modulos', '/tax-rates')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Tasas de impuestos
                    </button>
                    <button type="button" onClick={() => irA('config_modulos', '/types-of-service')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Tipos de servicio
                    </button>
                    <button type="button" onClick={() => irA('config_modulos', '/subscription')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Suscripción
                    </button>
                    <button type="button" onClick={() => irA('config_factura', '/config_factura')} className="w-full min-h-[52px] px-5 text-left text-base text-slate-700 hover:bg-orange-50">
                      → Facturación electrónica SIFEN
                    </button>
                </div>
              )}
            </div>
            {(esRepartidorHabilitado ? [
              ['Mis entregas', '/repartidor/entregas', Truck],
            ] : [
              ['Vender', '/pos', ShoppingCart],
              ...(ajustesEmpresa.enable_table_qr_orders ? [['Restaurante', '/restaurante/mapa', UtensilsCrossed]] : []),
              ['Productos', '/catalogo', Package],
              ['Histórico de ventas', '/todas_ventas', FileText],
              ['Presupuestos', '/presupuestos', ClipboardList],
              ['Pedidos pendientes', '/cobros', ClipboardList],
              ['Clientes', '/clientes', Users],
              ['Carta Online', '/carta-online', BookOpen],
              ['Mis entregas', '/repartidor/entregas', Truck],
              ['Caja', '/caja_registradora', DollarSign],
              ['Caja / Banco', '/cajas', Building2],
              ['Flujo de fondos', '/flujo-fondos', BarChart3],
              ['Informe de cajas', '/informe-caja-pago', FileText],
              ['Gastos', '/gastos', FileText],
              ['Compras', '/compras', ShoppingBag],
              ['Stock', '/apertura-stock', Package],
              ['Devoluciones', '/devoluciones_compra', RotateCw],
              ['Asistencia', '/asistencia', Clock3],
              ['CRM / Follow-ups', '/crm', Users],
              ['Reportes', '/ganancias_perdidas', BarChart3],
            ]).map(([etiqueta, ruta, Icono]) => (
              <button
                key={ruta}
                type="button"
                onClick={() => irA(etiqueta === 'Restaurante' ? 'restaurante' : etiqueta === 'Vender' ? 'pos' : etiqueta === 'Productos' ? 'catalogo' : etiqueta === 'Clientes' ? 'clientes' : etiqueta === 'Caja' ? 'caja_registradora' : etiqueta === 'Caja / Banco' ? 'cajas' : etiqueta === 'Gastos' ? 'gastos' : etiqueta === 'Compras' ? 'compras' : etiqueta === 'Reportes' ? 'ganancias_perdidas' : etiqueta === 'Informe de cajas' ? 'informe_caja_pago' : etiqueta === 'Devoluciones' ? 'devoluciones_compra' : etiqueta === 'Pedidos pendientes' ? 'cobros' : etiqueta === 'Histórico de ventas' ? 'todas_ventas' : etiqueta === 'Presupuestos' ? 'cotizaciones' : etiqueta === 'Flujo de fondos' ? 'flujo_fondos' : etiqueta === 'Mis entregas' ? 'repartidor_entregas' : 'inicio', ruta)}
                className="w-full min-h-[74px] px-8 flex items-center gap-6 text-left text-[21px] tracking-wide text-[#202020] hover:bg-[#fff5f0] active:bg-[#ffe9df]"
              >
                <Icono size={32} strokeWidth={2.1} className="shrink-0 text-[#161616]" />
                <span>{etiqueta}</span>
              </button>
            ))}

            <div className="border-t border-[#e5e5e5] mt-2 pt-2">
              <button type="button" onClick={() => { setMenuMovilAbierto(false); setGuiaVisible(true); }} className="w-full min-h-[74px] px-8 flex items-center gap-6 text-left text-[21px] tracking-wide text-[#202020] hover:bg-[#fff5f0]">
                <CircleHelp size={32} strokeWidth={2.1} className="shrink-0" />
                <span>Soporte</span>
              </button>
              <button type="button" onClick={cerrarSesion} className="w-full min-h-[74px] px-8 flex items-center gap-6 text-left text-[21px] tracking-wide text-[#e14c4c] hover:bg-red-50">
                <LogOut size={32} strokeWidth={2.1} className="shrink-0" />
                <span>Cerrar sesión</span>
              </button>
            </div>
            </>}
          </nav>

          <div className="border-t border-[#e5e5e5] px-8 py-5 text-center text-[#999] text-base shrink-0">
            ⓘ CDEpos v0.4.47 (build 78)
          </div>
        </aside>
      )}

      {/* ========================================== */}
      {/* MENÚ LATERAL IZQUIERDO (SIDEBAR COMPLETO)  */}
      {/* ========================================== */}
      {!posPantallaCompleta && (
        <aside className={`pypos-sidebar
          ${sidebarColapsado ? 'w-[78px]' : 'w-[228px]'}
          transition-[width,transform] duration-300 ease-out bg-white text-slate-800 flex flex-col h-full shadow-[4px_0_12px_rgba(15,23,42,0.06)] z-30
          fixed inset-y-0 left-0 transform ${menuMovilAbierto ? 'translate-x-0' : '-translate-x-full'}
          hidden md:relative md:translate-x-0 md:flex
        `}>
          {/* Logo Superior con botón de cerrar para móvil */}
          <div className="relative z-10 h-16 flex items-center justify-between px-4 bg-white border-b border-slate-200 overflow-hidden">
            <div className="flex-1 flex justify-center">
              <LogoPyPos variant={sidebarColapsado ? 'icon' : 'full'} size={sidebarColapsado ? 42 : 46} />
            </div>
            <button
              onClick={() => setMenuMovilAbierto(false)}
              className="md:hidden text-gray-500 hover:text-gray-800"
            >
              <X size={24} />
            </button>
          </div>

          {/* Lista de Navegación */}
          <nav className="scrollbar-none flex-1 overflow-y-auto overflow-x-hidden py-3 px-1 flex flex-col bg-[#f7f9fb] gap-0.5">
            {!soloPOS && puedeVerVista('ot') && (
                <PermittedLink to="/" onClick={() => irA('inicio', '/')} className={estiloBotonSimple('inicio')} title={t('home')}>
                  <LayoutDashboard size={18} strokeWidth={2} /> {!sidebarColapsado && t('home')}
                </PermittedLink>

            )}

            {/* MENÚ: GESTIÓN DE USUARIOS */}
            {(puedeVerVista('usuarios') || puedeVerVista('roles')) && (
              <>
                <button onClick={() => toggleMenu('usuarios')} aria-expanded={menuExpandido === 'usuarios'} className={estiloBotonDesplegable('usuarios')} title={t('userManagement')}>
                  <div className="flex items-center gap-3"><Users size={18} strokeWidth={2} /> {!sidebarColapsado && t('userManagement')}</div>
                  {!sidebarColapsado && (
                    indicadorDesplegable('usuarios')
                  )}
                </button>
                {!sidebarColapsado && (
                  <div aria-hidden={menuExpandido !== 'usuarios'} inert={menuExpandido !== 'usuarios' ? '' : undefined} style={estiloSubmenu('usuarios')} className="sidebar-submenu mx-1.5 flex flex-col py-1.5">
                    {puedeVerVista('usuarios') && (
                      <PermittedLink to="/usuarios" onClick={() => irA('usuarios', '/usuarios')} className={estiloSubItem('usuarios')}>{t('users')}</PermittedLink>
                    )}
                    {puedeVerVista('roles') && (
                      <PermittedLink to="/roles" onClick={() => irA('roles', '/roles')} className={estiloSubItem('roles')}>{t('roles')}</PermittedLink>
                    )}
                  </div>
                )}
              </>
            )}

            {/* MENÚ: CLIENTE / PROVEEDOR */}
            {(puedeVerVista('clientes') || puedeVerVista('proveedores') || puedeVerVista('importar_contactos')) && (
              <>
                <button onClick={() => toggleMenu('contactos')} aria-expanded={menuExpandido === 'contactos'} className={estiloBotonDesplegable('contactos')} title={t('contacts')}>
                  <div className="flex items-center gap-3"><Contact size={18} strokeWidth={2} /> {!sidebarColapsado && t('contacts')}</div>
                  {!sidebarColapsado && (
                    indicadorDesplegable('contactos')
                  )}
                </button>
                {!sidebarColapsado && (
                  <div aria-hidden={menuExpandido !== 'contactos'} inert={menuExpandido !== 'contactos' ? '' : undefined} style={estiloSubmenu('contactos')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                    <PermittedLink to="/proveedores" onClick={() => irA('proveedores', '/proveedores')} className={estiloSubItem('proveedores')}>{t('suppliers')}</PermittedLink>
                    <PermittedLink to="/clientes" onClick={() => irA('clientes', '/clientes')} className={estiloSubItem('clientes')}>{t('customers')}</PermittedLink>
                    <PermittedLink to="/grupos_clientes" onClick={() => irA('grupos_clientes', '/grupos_clientes')} className={estiloSubItem('grupos_clientes')}>{t('customerGroups')}</PermittedLink>
                    {(esAdmin || !permisosRol || permisosRol.clientes_proveedores?.['Agregar cliente'] === true || permisosRol.clientes_proveedores?.['Agregar proveedor'] === true) && <PermittedLink to="/importar-contactos" onClick={() => irA('importar_contactos', '/importar-contactos')} className={estiloSubItem('importar_contactos')}>Importar contactos</PermittedLink>}
                  </div>
                )}
              </>
            )}

            {/* MENÚ: PRODUCTOS */}
            {(['catalogo', 'agregar_producto', 'marcas', 'unidades', 'importar_productos', 'ajustes_stock', 'transferencias_stock'].some(puedeVerVista)) && (
              <>
                <button onClick={() => toggleMenu('productos')} aria-expanded={menuExpandido === 'productos'} aria-controls="submenu-productos" className={estiloBotonDesplegable('productos')} title={t('products')}>
                  <div className="flex items-center gap-3"><Package size={18} strokeWidth={2} /> {!sidebarColapsado && t('products')}</div>
                  {!sidebarColapsado && (
                    indicadorDesplegable('productos')
                  )}
                </button>
                {!sidebarColapsado && (
                  <div id="submenu-productos" aria-hidden={menuExpandido !== 'productos'} inert={menuExpandido !== 'productos' ? '' : undefined} style={estiloSubmenu('productos')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                    <PermittedLink to="/catalogo" onClick={() => irA('catalogo', '/catalogo')} className={estiloSubItem('catalogo')}>{t('productList')}</PermittedLink>
                    <PermittedLink to="/agregar_producto" onClick={() => irA('agregar_producto', '/agregar_producto')} className={estiloSubItem('agregar_producto')}>{t('addProduct')}</PermittedLink>
                    <PermittedLink to="/imprimir-etiquetas" onClick={() => irA('imprimir_etiquetas', '/imprimir-etiquetas')} className={estiloSubItem('imprimir_etiquetas')}>Imprimir etiquetas</PermittedLink>
                    <PermittedLink to="/variaciones-productos" onClick={() => irA('variaciones_productos', '/variaciones-productos')} className={estiloSubItem('variaciones_productos')}>Variaciones</PermittedLink>
                    {(esAdmin || !permisosRol || permisosRol.productos?.['Agregar producto'] === true) && <PermittedLink to="/importar-productos" onClick={() => irA('importar_productos', '/importar-productos')} className={estiloSubItem('importar_productos')}>Importar productos</PermittedLink>}
                    {(esAdmin || !permisosRol || permisosRol.productos?.['Ajustar stock'] === true) && <PermittedLink to="/importar-stock-inicial" onClick={() => irA('importar_stock_inicial', '/importar-stock-inicial')} className={estiloSubItem('importar_stock_inicial')}>Importar stock inicial</PermittedLink>}
                    <PermittedLink to="/grupos-precios-venta" onClick={() => irA('grupos_precios_venta', '/grupos-precios-venta')} className={estiloSubItem('grupos_precios_venta')}>Grupo de precios de venta</PermittedLink>
                    <PermittedLink to="/unidades" onClick={() => irA('unidades', '/unidades')} className={estiloSubItem('unidades')}>{t('units')}</PermittedLink>
                    <PermittedLink to="/categorias" onClick={() => irA('categorias', '/categorias')} className={estiloSubItem('categorias')}>{t('categories')}</PermittedLink>
                    <PermittedLink to="/marcas" onClick={() => irA('marcas', '/marcas')} className={estiloSubItem('marcas')}>{t('brands')}</PermittedLink>
                    <PermittedLink to="/garantias" onClick={() => irA('garantias_productos', '/garantias')} className={estiloSubItem('garantias_productos')}>Garantías</PermittedLink>
                  </div>
                )}
              </>
            )}

            {/* Fabricación se abre como una sola sección; sus opciones viven dentro del módulo. */}
            {(esAdmin || !permisosRol || permisosRol.productos?.['Ajustar stock'] === true) && (
              <PermittedLink to="/fabricacion" onClick={() => irA('fabricacion', '/fabricacion')} className={estiloBotonDesplegable('fabricacion')} title="Fabricación">
                <div className="flex items-center gap-3"><Factory size={18} strokeWidth={2} /> {!sidebarColapsado && 'Fabricación'}</div>
              </PermittedLink>
            )}

            {!soloPOS && puedeVerVista('ot') && (
                <PermittedLink to="/ot" onClick={() => irA('ot', '/ot')} className={estiloBotonSimple('ot')} title={t('workOrders')}>
                  <Wrench size={18} strokeWidth={2} /> {!sidebarColapsado && t('workOrders')}
                </PermittedLink>
            )}

            {/* MENÚ: COMPRAS (RECONECTADO) */}
            {(puedeVerVista('compras') || puedeVerVista('agregar_compra') || puedeVerVista('devoluciones_compra')) && (
              <>
                <button onClick={() => toggleMenu('compras')} aria-expanded={menuExpandido === 'compras'} className={estiloBotonDesplegable('compras')} title={t('purchases')}>
                  <div className="flex items-center gap-3"><ArrowDownToLine size={18} strokeWidth={2} /> {!sidebarColapsado && t('purchases')}</div>
                  {!sidebarColapsado && (
                    indicadorDesplegable('compras')
                  )}
                </button>
                {!sidebarColapsado && (
                  <div aria-hidden={menuExpandido !== 'compras'} inert={menuExpandido !== 'compras' ? '' : undefined} style={estiloSubmenu('compras')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                    <PermittedLink to="/compras" onClick={() => irA('compras', '/compras')} className={estiloSubItem('compras')}>{t('purchaseList')}</PermittedLink>
                    <PermittedLink to="/agregar_compra" onClick={() => irA('agregar_compra', '/agregar_compra')} className={estiloSubItem('agregar_compra')}>{t('addPurchase')}</PermittedLink>
                    <PermittedLink to="/devoluciones_compra" onClick={() => irA('devoluciones_compra', '/devoluciones_compra')} className={estiloSubItem('devoluciones_compra')}>{t('purchaseReturns')}</PermittedLink>
                  </div>
                )}
              </>
            )}

            {/* MENÚ: VENTAS */}
            {!soloPOS && ['todas_ventas', 'pos', 'cobros', 'cotizaciones', 'envios', 'remisiones_electronicas', 'descuentos_ventas', 'devoluciones_ventas', 'importar_ventas'].some(puedeVerVista) && (
              <>
                <button onClick={() => toggleMenu('ventas')} aria-expanded={menuExpandido === 'ventas'} className={estiloBotonDesplegable('ventas')} title={t('sales')}>
                  <div className="flex items-center gap-3"><ArrowUpFromLine size={18} strokeWidth={2} /> {!sidebarColapsado && t('sales')}</div>
                  {!sidebarColapsado && (
                    indicadorDesplegable('ventas')
                  )}
                </button>
                {!sidebarColapsado && (
                  <div aria-hidden={menuExpandido !== 'ventas'} inert={menuExpandido !== 'ventas' ? '' : undefined} style={estiloSubmenu('ventas')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                    <PermittedLink to="/todas_ventas" onClick={() => irA('todas_ventas', '/todas_ventas')} className={estiloSubItem('todas_ventas')}>{t('allSales')}</PermittedLink>
                    <PermittedLink to="/pos" aria-current={vistaActiva === 'pos' ? 'page' : undefined} onClick={() => irA('pos', '/pos')} className={estiloSubItem('pos')}>{t('pos')}</PermittedLink>
                    <PermittedLink to="/cobros" onClick={() => irA('cobros', '/cobros')} className={estiloSubItem('cobros')}>{t('pendingOrders')}</PermittedLink>
                    <PermittedLink to="/presupuestos" onClick={() => irA('cotizaciones', '/presupuestos')} className={estiloSubItem('cotizaciones')}>Presupuestos / Cotizaciones</PermittedLink>
                    <PermittedLink to="/envios" onClick={() => irA('envios', '/envios')} className={estiloSubItem('envios')}>Envíos</PermittedLink>
                    <PermittedLink to="/remisiones-electronicas" onClick={() => irA('remisiones_electronicas', '/remisiones-electronicas')} className={estiloSubItem('remisiones_electronicas')}>Remisiones electrónicas</PermittedLink>
                    <PermittedLink to="/descuentos" onClick={() => irA('descuentos_ventas', '/descuentos')} className={estiloSubItem('descuentos_ventas')}>Descuentos</PermittedLink>
                    <PermittedLink to="/devoluciones-ventas" onClick={() => irA('devoluciones_ventas', '/devoluciones-ventas')} className={estiloSubItem('devoluciones_ventas')}>Devoluciones</PermittedLink>
                    {(esAdmin || !permisosRol || permisosRol.ventas_pos?.['Acceder al Punto de Venta'] === true) && <PermittedLink to="/importar-ventas" onClick={() => irA('importar_ventas', '/importar-ventas')} className={estiloSubItem('importar_ventas')}>Importar ventas</PermittedLink>}
                  </div>
                )}
              </>
            )}

            {soloPOS && (
              <PermittedLink to="/pos" onClick={() => irA('pos', '/pos')} className={estiloBotonSimple('pos')} title="Punto de venta">
                <ArrowUpFromLine size={18} strokeWidth={2} /> {!sidebarColapsado && t('pos')}
              </PermittedLink>
            )}

            {!puedeVerVista('pos') && puedeVerPermiso('caja', 'Abrir caja') && (
              <PermittedLink to="/pos" onClick={() => irA('pos', '/pos')} className={estiloBotonSimple('pos')} title="Caja registradora">
                <ArrowUpFromLine size={18} strokeWidth={2} /> {!sidebarColapsado && t('cashRegister')}
              </PermittedLink>
            )}

            {(esAdmin || !permisosRol || permisosRol.productos?.['Transferir stock'] === true) && (
              <>
                <button onClick={() => toggleMenu('transferencias_stock')} aria-expanded={menuExpandido === 'transferencias_stock'} className={estiloBotonDesplegable('transferencias_stock')} title="Transferencias de stock">
                  <div className="flex items-center gap-3"><ArrowRightLeft size={18} strokeWidth={2} /> {!sidebarColapsado && 'Transferencias de stock'}</div>
                  {!sidebarColapsado && indicadorDesplegable('transferencias_stock')}
                </button>
                {!sidebarColapsado && <div aria-hidden={menuExpandido !== 'transferencias_stock'} inert={menuExpandido !== 'transferencias_stock' ? '' : undefined} style={estiloSubmenu('transferencias_stock')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                  <PermittedLink to="/transferencias-stock" onClick={() => irA('transferencias_stock', '/transferencias-stock')} className={estiloSubItem('transferencias_stock', '/transferencias-stock')}>Listar transferencias</PermittedLink>
                  <PermittedLink to="/transferencias-stock/nuevo" onClick={() => irA('transferencias_stock', '/transferencias-stock/nuevo')} className={estiloSubItem('', '/transferencias-stock/nuevo')}>Agregar transferencia</PermittedLink>
                </div>}
              </>
            )}

            {(esAdmin || !permisosRol || permisosRol.productos?.['Ajustar stock'] === true) && (
              <>
                <button onClick={() => toggleMenu('control_stock')} aria-expanded={menuExpandido === 'control_stock'} className={estiloBotonDesplegable('control_stock')} title="Control de stock">
                  <div className="flex items-center gap-3"><ClipboardCheck size={18} strokeWidth={2} /> {!sidebarColapsado && 'Control de stock'}</div>
                  {!sidebarColapsado && indicadorDesplegable('control_stock')}
                </button>
                {!sidebarColapsado && <div aria-hidden={menuExpandido !== 'control_stock'} inert={menuExpandido !== 'control_stock' ? '' : undefined} style={estiloSubmenu('control_stock')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                  <PermittedLink to="/control-stock" onClick={() => irA('ajustes_stock', '/control-stock')} className={estiloSubItem('ajustes_stock', '/control-stock')}>Listar controles de stock</PermittedLink>
                  <PermittedLink to="/control-stock/nuevo" onClick={() => irA('ajustes_stock', '/control-stock/nuevo')} className={estiloSubItem('', '/control-stock/nuevo')}>Nuevo control de stock</PermittedLink>
                </div>}
              </>
            )}

            {/* MENÚ: GASTOS */}
            {(puedeVerVista('gastos') || puedeVerVista('agregar_gasto')) && (
              <>
                <button onClick={() => toggleMenu('gastos')} aria-expanded={menuExpandido === 'gastos'} className={estiloBotonDesplegable('gastos')} title={t('expenses')}>
                  <div className="flex items-center gap-3"><ArrowDownToLine size={18} strokeWidth={2} /> {!sidebarColapsado && t('expenses')}</div>
                  {!sidebarColapsado && (
                    indicadorDesplegable('gastos')
                  )}
                </button>
                {!sidebarColapsado && (
                  <div aria-hidden={menuExpandido !== 'gastos'} inert={menuExpandido !== 'gastos' ? '' : undefined} style={estiloSubmenu('gastos')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                    <PermittedLink to="/gastos" onClick={() => irA('gastos', '/gastos')} className={estiloSubItem('gastos')}>{t('expenseList')}</PermittedLink>
                    <PermittedLink to="/gastos/agregar" onClick={() => irA('agregar_gasto', '/gastos/agregar')} className={estiloSubItem('agregar_gasto')}>{t('addExpense')}</PermittedLink>
                    <PermittedLink to="/gastos/categorias" onClick={() => irA('categorias_gastos', '/gastos/categorias')} className={estiloSubItem('categorias_gastos')}>{t('expenseCategories')}</PermittedLink>
                  </div>
                )}
              </>
            )}

            {/* MENÚ: CAJA / BANCO */}
            {(puedeVerVista('cajas') || puedeVerVista('informe_caja_pago')) && (
              <>
                <button onClick={() => toggleMenu('caja_banco')} aria-expanded={menuExpandido === 'caja_banco'} className={estiloBotonDesplegable('caja_banco')} title="Caja / Banco">
                  <div className="flex items-center gap-3"><CreditCard size={18} strokeWidth={2} /> {!sidebarColapsado && t('cashBank')}</div>
                  {!sidebarColapsado && (
                    indicadorDesplegable('caja_banco')
                  )}
                </button>
                {!sidebarColapsado && (
                  <div aria-hidden={menuExpandido !== 'caja_banco'} inert={menuExpandido !== 'caja_banco' ? '' : undefined} style={estiloSubmenu('caja_banco')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                    <PermittedLink to="/cajas" onClick={() => irA('cajas', '/cajas')} className={estiloSubItem('cajas')}>{t('cashRegisters')}</PermittedLink>
                    <PermittedLink to="/informe-caja-pago" onClick={() => irA('informe_caja-pago', '/informe-caja-pago')} className={estiloSubItem('informe_caja_pago')}>{t('paymentReport')}</PermittedLink>
                  </div>
                )}
              </>
            )}

            {/* Informes sigue el orden del submenú de Micdepos. */}
            {['ganancias_perdidas', 'informes_operativos', 'informes_micdepos', 'caja_registradora', 'ventas_por_producto', 'compras_por_producto'].some(puedeVerVista) && (
              <>
                <button onClick={() => toggleMenu('informes')} aria-expanded={menuExpandido === 'informes'} className={estiloBotonDesplegable('informes')} title="Informes">
                  <div className="flex items-center gap-3"><BarChart3 size={18} strokeWidth={2} /> {!sidebarColapsado && t('reports')}</div>
                  {!sidebarColapsado && indicadorDesplegable('informes')}
                </button>
                {!sidebarColapsado && <div aria-hidden={menuExpandido !== 'informes'} inert={menuExpandido !== 'informes' ? '' : undefined} style={estiloSubmenu('informes')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                  <PermittedLink to="/ganancias_perdidas" onClick={() => irA('ganancias_perdidas', '/ganancias_perdidas')} className={estiloSubItem('', '/ganancias_perdidas')}>Ganancias y Pérdidas</PermittedLink>
                  <PermittedLink to="/informes/compras-ventas" onClick={() => irA('informes_micdepos', '/informes/compras-ventas')} className={estiloSubItem('', '/informes/compras-ventas')}>Compras y Ventas</PermittedLink>
                  <PermittedLink to="/informes/iva" onClick={() => irA('informes_operativos', '/informes/iva')} className={estiloSubItem('', '/informes/iva')}>Informe Fiscal (IVA)</PermittedLink>
                  <PermittedLink to="/informes/rg-90" onClick={() => irA('informes_micdepos', '/informes/rg-90')} className={estiloSubItem('', '/informes/rg-90')}>RG 90 — Marangatu</PermittedLink>
                  <PermittedLink to="/informes/clientes-proveedores" onClick={() => irA('informes_micdepos', '/informes/clientes-proveedores')} className={estiloSubItem('', '/informes/clientes-proveedores')}>Proveedores y Clientes</PermittedLink>
                  <PermittedLink to="/informes/grupos-clientes" onClick={() => irA('informes_micdepos', '/informes/grupos-clientes')} className={estiloSubItem('', '/informes/grupos-clientes')}>Grupos de clientes</PermittedLink>
                  <PermittedLink to="/informes/stock" onClick={() => irA('informes_operativos', '/informes/stock')} className={estiloSubItem('', '/informes/stock')}>Inventario / Stock</PermittedLink>
                  <PermittedLink to="/informes/vencimientos" onClick={() => irA('informes_operativos', '/informes/vencimientos')} className={estiloSubItem('', '/informes/vencimientos')}>Vencimiento de productos</PermittedLink>
                  <PermittedLink to="/informes/ajustes" onClick={() => irA('informes_operativos', '/informes/ajustes')} className={estiloSubItem('', '/informes/ajustes')}>Ajustes de inventario</PermittedLink>
                  <PermittedLink to="/informes/productos-mas-vendidos" onClick={() => irA('informes_micdepos', '/informes/productos-mas-vendidos')} className={estiloSubItem('', '/informes/productos-mas-vendidos')}>Productos más vendidos</PermittedLink>
                  <PermittedLink to="/informes/detalle-articulo" onClick={() => irA('informes_micdepos', '/informes/detalle-articulo')} className={estiloSubItem('', '/informes/detalle-articulo')}>Detalle por artículo</PermittedLink>
                  <PermittedLink to="/compras-por-producto" onClick={() => irA('compras_por_producto', '/compras-por-producto')} className={estiloSubItem('', '/compras-por-producto')}>Compras por producto</PermittedLink>
                  <PermittedLink to="/ventas-por-producto" onClick={() => irA('ventas_por_producto', '/ventas-por-producto')} className={estiloSubItem('', '/ventas-por-producto')}>Ventas por producto</PermittedLink>
                  <PermittedLink to="/informes/pagos-compras" onClick={() => irA('informes_micdepos', '/informes/pagos-compras')} className={estiloSubItem('', '/informes/pagos-compras')}>Pagos de compra</PermittedLink>
                  <PermittedLink to="/cobro-de-ventas" onClick={() => irA('cobro_de_ventas', '/cobro-de-ventas')} className={estiloSubItem('', '/cobro-de-ventas')}>Cobros de venta</PermittedLink>
                  <PermittedLink to="/informes/gastos" onClick={() => irA('informes_operativos', '/informes/gastos')} className={estiloSubItem('', '/informes/gastos')}>Comprobantes de egresos</PermittedLink>
                  <PermittedLink to="/caja_registradora" onClick={() => irA('caja_registradora', '/caja_registradora')} className={estiloSubItem('', '/caja_registradora')}>Caja registradora</PermittedLink>
                  <PermittedLink to="/vendedores-comisiones" onClick={() => irA('vendedores_comisiones', '/vendedores-comisiones')} className={estiloSubItem('', '/vendedores-comisiones')}>Vendedores / Comisiones</PermittedLink>
                  <PermittedLink to="/ventas-por-personal" onClick={() => irA('ventas_por_personal', '/ventas-por-personal')} className={estiloSubItem('', '/ventas-por-personal')}>Ventas por personal</PermittedLink>
                  <PermittedLink to="/informes/actividad" onClick={() => irA('informes_micdepos', '/informes/actividad')} className={estiloSubItem('', '/informes/actividad')}>Historial de actividades</PermittedLink>
                </div>}
              </>
            )}
            {puedeVerVista('mesa_cambios') && !soloPOS && (!ajustesEmpresa.module_settings_explicit || ajustesEmpresa.module_mesa_cambios !== false) && (
              <PermittedLink to="/mesa-cambios" onClick={() => irA('mesa_cambios', '/mesa-cambios')} className={estiloBotonSimple('mesa_cambios')} title="Mesa de Cambios">
                <ArrowRightLeft size={18} strokeWidth={2} /> {!sidebarColapsado && 'Mesa de Cambios'}
              </PermittedLink>
            )}

            {puedeVerVista('pedidos') && !soloPOS && (
              <PermittedLink to="/pedidos" onClick={() => irA('pedidos', '/pedidos')} className={estiloBotonSimple('pedidos')} title="Pedidos">
                <ClipboardList size={18} strokeWidth={2} /> {!sidebarColapsado && 'Pedidos'}
              </PermittedLink>
            )}

            {puedeVerVista('restaurante') && !soloPOS && (
              <>
                <button onClick={() => toggleMenu('restaurante')} aria-expanded={menuExpandido === 'restaurante'} className={estiloBotonDesplegable('restaurante')} title="Restaurante">
                  <div className="flex items-center gap-3"><UtensilsCrossed size={18} strokeWidth={2} /> {!sidebarColapsado && 'Restaurante'}</div>
                  {!sidebarColapsado && indicadorDesplegable('restaurante')}
                </button>
                {!sidebarColapsado && <div aria-hidden={menuExpandido !== 'restaurante'} inert={menuExpandido !== 'restaurante' ? '' : undefined} style={estiloSubmenu('restaurante')} className="restaurant-sidebar-menu sidebar-submenu mx-1.5 flex flex-col rounded-b py-1.5">
                  <PermittedLink to="/restaurante/pos" onClick={() => irA('restaurante', '/restaurante/pos')} className={estiloSubItem('restaurante', '/restaurante/pos')}>POS Restaurante · Comanda</PermittedLink>
                  <PermittedLink to="/restaurante/mapa" onClick={() => irA('restaurante', '/restaurante/mapa')} className={estiloSubItem('restaurante', '/restaurante/mapa')}>Mapa de mesas</PermittedLink>
                  <PermittedLink to="/restaurante/pedidos" onClick={() => irA('restaurante', '/restaurante/pedidos')} className={estiloSubItem('restaurante', '/restaurante/pedidos')}>Pedidos en cocina</PermittedLink>
                  <PermittedLink to="/restaurante/cocina-pro" onClick={() => irA('restaurante', '/restaurante/cocina-pro')} className={estiloSubItem('restaurante', '/restaurante/cocina-pro')}>Cocina (Pro)</PermittedLink>
                  <details className="restaurant-sidebar-config" defaultOpen={["/restaurante/estaciones","/restaurante/mesas","/restaurante/delivery/configuracion","/restaurante/catalogos"].includes(location.pathname) || undefined}><summary>Configuraciones</summary>
                  <PermittedLink to="/restaurante/estaciones" onClick={() => irA('restaurante', '/restaurante/estaciones')} className={estiloSubItem('restaurante', '/restaurante/estaciones')}>Estaciones de Cocina</PermittedLink>
                  <PermittedLink to="/restaurante/mesas" onClick={() => irA('restaurante', '/restaurante/mesas')} className={estiloSubItem('restaurante', '/restaurante/mesas')}>Mesas</PermittedLink>
                  <PermittedLink to="/restaurante/delivery/configuracion" onClick={() => irA('restaurante', '/restaurante/delivery/configuracion')} className={estiloSubItem('restaurante', '/restaurante/delivery/configuracion')}>Delivery — Zonas y Repartidores</PermittedLink>
                  <PermittedLink to="/restaurante/catalogos" onClick={() => irA('restaurante', '/restaurante/catalogos')} className={estiloSubItem('restaurante', '/restaurante/catalogos')}>Carta Online (Catálogos)</PermittedLink>
                  <PermittedLink to="/restaurante/delivery" onClick={() => irA('restaurante', '/restaurante/delivery')} className={estiloSubItem('restaurante', '/restaurante/delivery')}>Pedidos de delivery</PermittedLink>
                  </details>
                  <PermittedLink to="/restaurante/historial" onClick={() => irA('restaurante', '/restaurante/historial')} className={estiloSubItem('restaurante', '/restaurante/historial')}>Historial</PermittedLink>
                </div>}
              </>
            )}

            {puedeVerVista('repartidor_entregas') && (!soloPOS || esRepartidorHabilitado) && <PermittedLink to="/repartidor/entregas" onClick={() => irA('repartidor_entregas', '/repartidor/entregas')} className={estiloBotonSimple('repartidor_entregas')} title="Mis entregas"><Truck size={18} strokeWidth={2} /> {!sidebarColapsado && 'Mis entregas'}</PermittedLink>}

            <PermittedLink to="/plantillas-notificacion" onClick={() => irA('plantillas_notificacion', '/plantillas-notificacion')} className={estiloBotonSimple('plantillas_notificacion')} title="Plantillas de notificación">
              <Mail size={18} strokeWidth={2} /> {!sidebarColapsado && 'Plantillas de notificación'}
            </PermittedLink>
            {/* MENÚ: CONFIGURACIONES */}
            {(puedeVerVista('config_empresa') || puedeVerVista('ubicaciones_comerciales')) && <>
              <button onClick={() => toggleMenu('configuraciones')} aria-expanded={menuExpandido === 'configuraciones'} className={estiloBotonDesplegable('configuraciones')} title="Configuraciones">
                <div className="flex items-center gap-3"><Settings size={18} strokeWidth={2} /> {!sidebarColapsado && t('settings')}</div>
                {!sidebarColapsado && (
                  indicadorDesplegable('configuraciones')
                )}
              </button>
              {!sidebarColapsado && (
                <div aria-hidden={menuExpandido !== 'configuraciones'} inert={menuExpandido !== 'configuraciones' ? '' : undefined} style={estiloSubmenu('configuraciones')} className="sidebar-submenu mx-1.5 flex flex-col rounded-b bg-[#1e1f35] py-1.5">
                  <PermittedLink to="/config_empresa" onClick={() => irA('config_empresa', '/config_empresa')} className={estiloSubItem('config_empresa')}>{t('companySettings')}</PermittedLink>
                    <PermittedLink to="/ubicaciones_comerciales" onClick={() => irA('ubicaciones_comerciales', '/ubicaciones_comerciales')} className={estiloSubItem('ubicaciones_comerciales')}>{t('commercialLocations')}</PermittedLink>
                    <PermittedLink to="/invoice-schemes" onClick={() => irA('config_modulos', '/invoice-schemes')} className={estiloSubItem('config_modulos', '/invoice-schemes')}>Configuración de factura</PermittedLink>
                    <PermittedLink to="/barcodes" onClick={() => irA('config_modulos', '/barcodes')} className={estiloSubItem('config_modulos', '/barcodes')}>Configuraciones de código de barras</PermittedLink>
                    <PermittedLink to="/printers" onClick={() => irA('config_modulos', '/printers')} className={estiloSubItem('config_modulos', '/printers')}>Impresoras de tickets</PermittedLink>
                    <PermittedLink to="/scales" onClick={() => irA('config_modulos', '/scales')} className={estiloSubItem('config_modulos', '/scales')}>Balanzas de red</PermittedLink>
                    <PermittedLink to="/tax-rates" onClick={() => irA('config_modulos', '/tax-rates')} className={estiloSubItem('config_modulos', '/tax-rates')}>Tasas de impuestos</PermittedLink>
                    <PermittedLink to="/types-of-service" onClick={() => irA('config_modulos', '/types-of-service')} className={estiloSubItem('config_modulos', '/types-of-service')}>Tipos de servicio</PermittedLink>
                    <PermittedLink to="/subscription" onClick={() => irA('config_modulos', '/subscription')} className={estiloSubItem('config_modulos', '/subscription')}>Suscripción</PermittedLink>
                    <PermittedLink to="/config_factura" onClick={() => irA('config_factura', '/config_factura')} className={estiloSubItem('config_factura')}>Facturación electrónica SIFEN</PermittedLink>
                </div>
              )}
            </>}

            {puedeVerVista('catalogo_qr') && <PermittedLink to="/catalogo-qr" onClick={() => irA('catalogo_qr', '/catalogo-qr')} className={estiloBotonSimple('catalogo_qr')} title="Catálogo QR">
              <div className="flex items-center gap-3"><QrCode size={18} strokeWidth={2} /> {!sidebarColapsado && 'Catálogo QR'}</div>
            </PermittedLink>}

            {esDesarrollador && (
              <PermittedLink to="/admin-desarrollador" onClick={() => irA('admin_desarrollador', '/admin-desarrollador')} className={estiloBotonSimple('admin_desarrollador')} title="Panel de desarrollador">
                <ShieldCheck size={18} strokeWidth={2} /> {!sidebarColapsado && 'Panel desarrollador'}
              </PermittedLink>
            )}
            {esDesarrollador && (
              <PermittedLink to="/asistente-llamadas" onClick={() => irA('asistente_llamadas', '/asistente-llamadas')} className={estiloBotonSimple('asistente_llamadas')} title="Asistente de llamadas">
                <PhoneCall size={18} strokeWidth={2} /> {!sidebarColapsado && 'Asistente de llamadas'}
              </PermittedLink>
            )}
          </nav>

        </aside>
      )}

      {/* ========================================== */}
      {/* ÁREA PRINCIPAL DERECHA (MAIN CONTENT)      */}
      {/* ========================================== */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">

        {/* Header Superior */}
        {!posPantallaCompleta && (
          <header className="pypos-topbar relative z-50 h-14 md:h-16 flex items-center justify-between px-4 md:px-6 border-b border-slate-200">
            <div className="flex items-center gap-3 flex-1">
              {/* BOTÓN HAMBURGUESA PARA MÓVIL */}
              <button
                onClick={() => setMenuMovilAbierto(true)}
                className="md:hidden flex items-center justify-center w-8 h-8 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-[#f59e0b] transition-colors"
              >
                <Menu size={22} />
              </button>

              {/* BOTÓN PARA COLAPSAR/EXPANDIR EL MENÚ (Escritorio) */}
              <button
                onClick={() => setSidebarColapsado(!sidebarColapsado)}
                title={sidebarColapsado ? 'Expandir menú' : 'Colapsar menú'}
                className="hidden md:flex items-center justify-center w-9 h-9 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-[#245a81] transition-colors"
                aria-label={sidebarColapsado ? 'Expandir menú' : 'Colapsar menú'}
              >
                <span className="relative flex flex-col items-center justify-center w-5 h-4">
                  <span className={`block h-0.5 w-5 rounded-full bg-current transition-all duration-300 ${sidebarColapsado ? 'translate-y-1.5 rotate-45' : 'translate-y-0 rotate-0'}`} />
                  <span className={`block h-0.5 w-5 rounded-full bg-current transition-all duration-300 my-0.5 ${sidebarColapsado ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'}`} />
                  <span className={`block h-0.5 w-5 rounded-full bg-current transition-all duration-300 ${sidebarColapsado ? '-translate-y-1.5 -rotate-45' : 'translate-y-0 rotate-0'}`} />
                </span>
              </button>
            </div>

            {/* TÍTULO CENTRADO */}
            <h2 className="text-gray-800 font-black text-base md:text-lg text-center flex-1 hidden md:block">
                {tituloModulo}
              </h2>
            <div className="flex-1"></div>
            <div className="hidden md:flex items-center gap-2 lg:gap-3">
                <LanguageSelector compact />
              <div className="relative">
                <button type="button" onClick={() => { setMenuAlertasAbierto((abierto) => !abierto); setMenuAccionesAbierto(false); setMenuCuentaAbierto(false); }} className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-sky-200 hover:text-[#245a81]" aria-label={`Alertas de inventario: ${alertasInventario.length}`} aria-expanded={menuAlertasAbierto} aria-haspopup="menu">
                  <Bell size={18} />
                  {alertasInventario.length > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white shadow">{alertasInventario.length > 99 ? '99+' : alertasInventario.length}</span>}
                </button>
                {menuAlertasAbierto && <div className="absolute right-0 top-12 z-[60] w-[min(92vw,390px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" role="menu" aria-label="Alertas de inventario">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><div><p className="text-sm font-bold text-slate-800">Alertas de inventario</p><p className="text-xs text-slate-500">{alertasInventario.length} aviso{alertasInventario.length === 1 ? '' : 's'} activo{alertasInventario.length === 1 ? '' : 's'}</p></div><Bell size={17} className="text-orange-500" /></div>
                  <div className="max-h-[min(60vh,440px)] overflow-y-auto">
                    {cargandoAlertasInventario && <p className="p-5 text-center text-sm text-slate-500">Consultando stock y vencimientos…</p>}
                    {!cargandoAlertasInventario && errorAlertasInventario && <p className="p-5 text-sm text-red-700">No se pudieron consultar las alertas. Revisá la conexión y volvé a abrir la campana.</p>}
                    {!cargandoAlertasInventario && !errorAlertasInventario && alertasInventario.length === 0 && <div className="p-6 text-center"><span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">✓</span><p className="text-sm font-semibold text-slate-700">Todo en orden</p><p className="mt-1 text-xs text-slate-500">No hay productos con stock bajo ni próximos a vencer.</p></div>}
                    {!cargandoAlertasInventario && !errorAlertasInventario && alertasInventario.slice(0, 20).map((alerta) => {
                      const esStock = alerta.tipo === 'stock';
                      const titulo = esStock ? (alerta.stock <= 0 ? 'Sin stock' : 'Stock bajo') : (alerta.dias < 0 ? 'Producto vencido' : 'Próximo a vencer');
                      const detalle = esStock
                        ? `Disponible: ${alerta.stock.toLocaleString('es-PY')} · mínimo: ${alerta.umbral.toLocaleString('es-PY')}`
                        : `${alerta.dias < 0 ? `Venció hace ${Math.abs(alerta.dias)} día(s)` : `Vence en ${alerta.dias} día(s)`} · ${new Date(`${alerta.fecha}T00:00:00`).toLocaleDateString('es-PY')}`;
                      return <button key={alerta.id} type="button" role="menuitem" onClick={() => { setMenuAlertasAbierto(false); irA(esStock ? 'catalogo' : 'informes_operativos', esStock ? '/catalogo' : '/informes/vencimientos'); }} className="flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50">
                        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${alerta.nivel === 'critico' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}>{esStock ? <PackageX size={16} /> : <CalendarClock size={16} />}</span>
                        <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">{titulo}</span><span className="text-[10px] text-slate-400">{alerta.codigo || ''}</span></span><span className="mt-0.5 block truncate text-sm font-semibold text-slate-800">{alerta.nombre}</span><span className="mt-0.5 block text-xs text-slate-500">{detalle}</span></span>
                      </button>;
                    })}
                    {alertasInventario.length > 20 && !cargandoAlertasInventario && <p className="px-4 py-2 text-center text-xs text-slate-500">Se muestran 20 de {alertasInventario.length} avisos.</p>}
                  </div>
                  <div className="flex gap-2 border-t border-slate-100 bg-slate-50 px-3 py-2"><button type="button" onClick={() => { setMenuAlertasAbierto(false); irA('catalogo', '/catalogo'); }} className="flex-1 rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-white">Ver catálogo</button><button type="button" onClick={() => { setMenuAlertasAbierto(false); irA('informes_operativos', '/informes/vencimientos'); }} className="flex-1 rounded-lg bg-orange-500 px-3 py-2 text-xs font-bold text-white hover:bg-orange-600">Ver vencimientos</button></div>
                </div>}
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuAccionesAbierto((abierto) => !abierto)}
                  className="flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 bg-white text-slate-700 hover:border-sky-200 hover:text-[#245a81] transition-colors"
                  aria-label="Acciones rápidas"
                  aria-expanded={menuAccionesAbierto}
                  aria-haspopup="menu"
                >
                  <span className="text-xl leading-none">＋</span>
                </button>
                {menuAccionesAbierto && (
                  <div className="absolute left-0 top-12 z-50 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" role="menu">
                    <button type="button" onClick={() => { setMenuAccionesAbierto(false); abrirAccionInicio('calendario'); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50" role="menuitem">
                      <CalendarDays size={16} className="text-slate-500" />
                      Calendario
                    </button>
                    <button type="button" onClick={() => { setMenuAccionesAbierto(false); abrirAccionInicio('tarea'); }} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50" role="menuitem">
                      <ClipboardList size={16} className="text-orange-500" />
                      Agregar a hacer
                    </button>
                    <button type="button" onClick={() => { setMenuAccionesAbierto(false); abrirAccionInicio('solicitudes'); }} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50" role="menuitem">
                      <CircleHelp size={16} className="text-sky-500" />
                      Recorrido de solicitud
                    </button>
                  </div>
                )}
              </div>
              <button className="flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 bg-white text-slate-700 hover:border-sky-200 hover:text-[#245a81] transition-colors">
                <ClipboardList size={17} />
              </button>
              <button
                onClick={() => irA('pos', '/pos')}
                className="flex items-center gap-2 bg-[#245a81] text-white px-4 py-2.5 rounded-md font-semibold hover:bg-[#204b6d] transition-colors"
              >
                <ShoppingCart size={17} />
                <span className="text-sm">Punto de venta</span>
              </button>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm">
                <Clock3 size={16} className="text-slate-500" />
                <span>{fechaHeaderEmpresa}</span>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuCuentaAbierto((abierto) => !abierto)}
                  className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-sky-200 hover:text-[#245a81] transition-colors"
                  aria-expanded={menuCuentaAbierto}
                  aria-haspopup="menu"
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#e96b25] text-white text-[10px] font-bold">
                    {(perfilUsuario?.empresas?.nombre || 'N').charAt(0).toUpperCase()}
                  </span>
                  <span>{perfilUsuario?.empresas?.nombre || 'Mi Negocio'}</span>
                  <span className="text-xs text-slate-400">{menuCuentaAbierto ? '▲' : '▼'}</span>
                </button>
                {menuCuentaAbierto && (
                  <div className="absolute right-0 top-12 z-50 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" role="menu">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Mi cuenta</p>
                      <p className="mt-1 text-sm font-bold text-slate-800">{perfilUsuario?.empresas?.nombre || 'Mi Negocio'}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{perfilUsuario?.email || session?.user?.email || ''}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMenuCuentaAbierto(false)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                      role="menuitem"
                    >
                      <Users size={16} className="text-slate-500" />
                      Perfil
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMenuCuentaAbierto(false); irA('config_empresa', '/configuracion'); }}
                      className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                      role="menuitem"
                    >
                      <Settings size={16} className="text-slate-500" />
                      Configuraciones
                    </button>
                    <button
                      type="button"
                      onClick={cerrarSesion}
                      className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-3 text-left text-sm text-red-600 hover:bg-red-50"
                      role="menuitem"
                    >
                      <LogOut size={16} />
                      Desconectar
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>
        )}

        {/* Inyección de los Módulos Activos */}
        <main className={`pypos-main flex-1 bg-[var(--ui-canvas)] ${posPantallaCompleta ? 'overflow-hidden pb-0' : restaurantePosPantallaCompleta ? 'min-h-0 overflow-hidden pb-16 md:pb-0' : 'overflow-y-auto pb-16 md:pb-0'} ${posPantallaCompleta || restaurantePosPantallaCompleta ? '' : 'p-3 md:p-6'}`}>
          <div key={`${vistaActiva}-${refreshKey}`} className={`pypos-screen-enter${restaurantePosPantallaCompleta ? ' h-full min-h-0' : ''}`}>
            <Suspense fallback={<div className="p-10 text-center text-gray-500">{t('loading')}</div>}>
              {renderizarVista()}
            </Suspense>
          </div>
        </main>

        {/* BARRA DE NAVEGACIÓN INFERIOR PARA MÓVIL */}
        {!posPantallaCompleta && (
          <nav
            style={{
              '--pypos-mobile-count': esRepartidorEnEntregas
                ? 4
                : esRepartidorHabilitado ? 2
                : Math.max(1, mobileNavKeys.length),
              '--pypos-mobile-index': esRepartidorEnEntregas
                ? Math.max(0, mobileNavKeys.indexOf(mobileNavActiveKey))
                : esRepartidorHabilitado ? (vistaActiva === 'repartidor_entregas' ? 0 : 1)
                : Math.max(0, mobileNavKeys.indexOf(mobileNavActiveKey)),
            }}
            className={`pypos-mobile-nav md:hidden fixed bottom-0 left-0 right-0 h-16 flex items-center justify-around px-1 z-40 ${esRepartidorEnEntregas ? 'delivery-mobile-nav' : ''}`}
          >
            <span className="pypos-mobile-nav-indicator" aria-hidden="true" />
            {esRepartidorEnEntregas ? <>
              {[
                { id: 'inicio', label: 'Inicio', icon: Home },
                { id: 'mapa', label: 'Mapa', icon: MapPinned },
                { id: 'pedidos', label: 'Pedidos', icon: ClipboardList },
                { id: 'perfil', label: 'Perfil', icon: UserRound },
              ].map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setPestanaRepartidor(id)} aria-current={pestanaRepartidor === id ? 'page' : undefined} className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-2 transition-colors ${pestanaRepartidor === id ? 'bg-[#2b2d30] text-orange-400' : 'text-slate-400 hover:text-white'}`} title={label}><Icon size={22}/><span className="text-[10px] font-bold">{label}</span></button>)}
            </> : esRepartidorHabilitado ? <>
              <button
                type="button"
                onClick={() => irA('repartidor_entregas', '/repartidor/entregas')}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-2 rounded-lg transition-colors ${vistaActiva === 'repartidor_entregas' ? 'bg-[#e8f1f8] text-[#245a81]' : 'text-gray-500 hover:text-gray-700'}`}
                title="Mis pedidos"
              >
                <Truck size={22} />
                <span className="text-[10px] font-bold">Mis pedidos</span>
              </button>
              <button
                type="button"
                onClick={cerrarSesion}
                className="flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-2 rounded-2xl text-red-600 transition-colors hover:bg-red-50"
                title="Salir de la cuenta"
                aria-label="Salir de la cuenta"
              >
                <LogOut size={22} />
                <span className="text-[10px] font-bold">Salir</span>
              </button>
            </> : <>
            {/* VENDER */}
            {puedeVerVista('pos') && <button
              onClick={() => irA('pos', '/pos')}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-2 rounded-lg transition-colors ${
                vistaActiva === 'pos'
                  ? 'bg-[#e8f1f8] text-[#245a81]'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              title="Vender"
            >
              <ShoppingCart size={22} />
              <span className="text-[10px] font-bold">Vender</span>
            </button>}

            {/* PRODUCTOS */}
            {puedeVerVista('catalogo') && <button
              onClick={() => irA('catalogo', '/catalogo')}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-2 rounded-lg transition-colors ${
                vistaActiva === 'catalogo'
                  ? 'bg-[#e8f1f8] text-[#245a81]'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              title="Productos"
            >
              <Package size={22} />
              <span className="text-[10px] font-bold">Productos</span>
            </button>}

            {/* CAJA */}
            {puedeVerVista('cajas') && <button
              onClick={() => irA('cajas', '/cajas')}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-2 rounded-lg transition-colors ${
                vistaActiva === 'cajas'
                  ? 'bg-[#e8f1f8] text-[#245a81]'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              title="Caja"
            >
              <DollarSign size={22} />
              <span className="text-[10px] font-bold">Caja</span>
            </button>}

            {/* CLIENTES */}
            {puedeVerVista('clientes') && <button
              onClick={() => irA('clientes', '/clientes')}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-2 rounded-lg transition-colors ${
                vistaActiva === 'clientes'
                  ? 'bg-[#e8f1f8] text-[#245a81]'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              title="Clientes"
            >
              <Users size={22} />
              <span className="text-[10px] font-bold">Clientes</span>
            </button>}

            {/* REPORTES */}
            {puedeVerVista('ganancias_perdidas') && <button
              onClick={() => irA('ganancias_perdidas', '/ganancias_perdidas')}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 px-2 rounded-lg transition-colors ${
                vistaActiva === 'ganancias_perdidas'
                  ? 'bg-[#e8f1f8] text-[#245a81]'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              title="Reportes"
            >
              <BarChart3 size={22} />
              <span className="text-[10px] font-bold">Reportes</span>
            </button>}
            </>}
          </nav>
        )}

        {!posPantallaCompleta && <button type="button" onClick={() => setGuiaVisible(true)} className="fixed bottom-[4.75rem] right-4 z-40 inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-xl transition hover:bg-slate-700 md:bottom-5" aria-label="Abrir guía de inicio">
          <BookOpen size={17} /> <span>Guía</span>
        </button>}

        <GuiaInicial
          empresaId={empresaInfo.id}
          usuarioId={perfilUsuario?.auth_user_id || session?.user?.id}
          empresaNombre={empresaInfo.nombre || perfilUsuario?.empresas?.nombre}
          moneda={ajustesEmpresa.currency || 'PYG'}
          cajaAbierta={Boolean(cajaActual)}
          soloPOS={soloPOS}
          puedeAbrirVista={puedeVerVista}
          onNavegar={(vista, ruta) => irA(vista, ruta)}
          visible={guiaVisible}
          onCerrar={() => setGuiaVisible(false)}
          onAbrir={() => setGuiaVisible(true)}
        />

      </div>
    </div>
  );
}
