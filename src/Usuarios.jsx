import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Download,
  Eye, FileSpreadsheet, FileText, Mail, MapPin, Printer, Search, Settings,
  ShieldCheck, Trash2, UserRound, X, Pencil,
} from 'lucide-react';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import AgregarUsuario from './AgregarUsuario';
import { useNotificacion } from './NotificacionContext';
import { useLanguage } from './LanguageContext';

const COLUMNAS = [
  { key: 'nombre_usuario', label: 'Nombre de usuario', sortable: true },
  { key: 'nombre', label: 'Nombre', sortable: true },
  { key: 'rol', label: 'Rol', sortable: true },
  { key: 'email', label: 'Email', sortable: true },
];

const textoSeguro = (value) => String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim();
const escaparCsv = (value) => `"${textoSeguro(value).replace(/"/g, '""')}"`;
const escaparHtml = (value) => textoSeguro(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const Usuarios = () => {
  const { t } = useLanguage();
  const { id: empresaId } = useEmpresaInfo();
  const { confirmar } = useNotificacion();
  const [usuarios, setUsuarios] = useState([]);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [porPagina, setPorPagina] = useState(25);
  const [paginaActual, setPaginaActual] = useState(1);
  const [orden, setOrden] = useState({ key: 'id', asc: false });
  const [mostrarColumnas, setMostrarColumnas] = useState(false);
  const [columnasVisibles, setColumnasVisibles] = useState({
    nombre_usuario: true, nombre: true, rol: true, email: true,
  });
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [usuarioVer, setUsuarioVer] = useState(null);

  const cargarUsuarios = async () => {
    setCargando(true);
    setErrorCarga('');
    try {
      if (!empresaId) {
        setUsuarios([]);
        setUbicaciones([]);
        return;
      }

      const [resultadoUsuarios, resultadoUbicaciones] = await Promise.all([
        supabase.from('usuarios').select('*, roles(nombre)').eq('empresa_id', empresaId).order('id', { ascending: false }),
        supabase.from('ubicaciones_comerciales').select('id, nombre, codigo_ubicacion').eq('empresa_id', empresaId).order('creado_en'),
      ]);

      if (resultadoUsuarios.error && resultadoUsuarios.error.code !== '42P01') throw resultadoUsuarios.error;
      setUsuarios(resultadoUsuarios.data || []);
      if (!resultadoUbicaciones.error) setUbicaciones(resultadoUbicaciones.data || []);
    } catch (error) {
      console.error('Error al cargar usuarios:', error.message);
      setErrorCarga(error.message || t('loadError'));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarUsuarios();
    // cargarUsuarios intentionally uses only the active company scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId]);

  const usuariosFiltrados = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase();
    const filtrados = usuarios.filter((usuario) => {
      if (!termino) return true;
      return [usuario.nombre, usuario.apellido, usuario.nombre_usuario, usuario.email, usuario.roles?.nombre]
        .some((valor) => String(valor || '').toLocaleLowerCase().includes(termino));
    });

    if (orden.key === 'id') return filtrados;
    return [...filtrados].sort((a, b) => {
      const valorA = orden.key === 'rol' ? a.roles?.nombre : a[orden.key];
      const valorB = orden.key === 'rol' ? b.roles?.nombre : b[orden.key];
      const comparacion = String(valorA || '').localeCompare(String(valorB || ''), 'es', { sensitivity: 'base', numeric: true });
      return orden.asc ? comparacion : -comparacion;
    });
  }, [usuarios, busqueda, orden]);

  const totalPaginas = porPagina === 'all' ? 1 : Math.max(1, Math.ceil(usuariosFiltrados.length / porPagina));
  const paginaSegura = Math.min(paginaActual, totalPaginas);
  const inicio = usuariosFiltrados.length === 0 ? 0 : porPagina === 'all' ? 1 : ((paginaSegura - 1) * porPagina) + 1;
  const fin = porPagina === 'all' ? usuariosFiltrados.length : Math.min(paginaSegura * porPagina, usuariosFiltrados.length);
  const filasVisibles = porPagina === 'all'
    ? usuariosFiltrados
    : usuariosFiltrados.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina);
  const columnasExportables = COLUMNAS.filter((columna) => columnasVisibles[columna.key]);

  const valorColumna = (usuario, key) => {
    if (key === 'rol') return usuario.roles?.nombre || 'Sin rol';
    if (key === 'nombre') return [usuario.nombre, usuario.apellido].filter(Boolean).join(' ') || '—';
    return usuario[key] || '—';
  };

  const cambiarOrden = (key) => {
    setOrden((actual) => ({ key, asc: actual.key === key ? !actual.asc : true }));
    setPaginaActual(1);
  };

  const descargar = (contenido, nombre, tipo) => {
    const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportarCsv = () => {
    const contenido = [
      columnasExportables.map((columna) => escaparCsv(columna.label)).join(','),
      ...usuariosFiltrados.map((usuario) => columnasExportables.map((columna) => escaparCsv(valorColumna(usuario, columna.key))).join(',')),
    ].join('\r\n');
    descargar(`\ufeff${contenido}`, `usuarios-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
  };

  const exportarExcel = async () => {
    try {
      const XLSX = await import('xlsx');
      const datos = [
        columnasExportables.map((columna) => columna.label),
        ...usuariosFiltrados.map((usuario) => columnasExportables.map((columna) => valorColumna(usuario, columna.key))),
      ];
      const hoja = XLSX.utils.aoa_to_sheet(datos);
      const libro = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(libro, hoja, 'Usuarios');
      XLSX.writeFile(libro, `usuarios-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (error) {
      window.alert(`No se pudo crear el Excel: ${error.message}`);
    }
  };

  const contenidoImpresion = () => {
    const cabeceras = columnasExportables.map((columna) => `<th>${escaparHtml(columna.label)}</th>`).join('');
    const filas = usuariosFiltrados.map((usuario) => `<tr>${columnasExportables.map((columna) => `<td>${escaparHtml(valorColumna(usuario, columna.key))}</td>`).join('')}</tr>`).join('');
    return `<html lang="es"><head><meta charset="utf-8"><title>Usuarios PyPos</title><style>body{font:12px Arial,sans-serif;color:#0f172a;padding:24px}h1{font-size:20px;margin:0 0 6px}p{color:#64748b;margin:0 0 18px}table{width:100%;border-collapse:collapse}th,td{padding:8px;border:1px solid #dbe2ea;text-align:left}th{background:#f1f5f9;text-transform:uppercase;font-size:10px}tr:nth-child(even){background:#f8fafc}@media print{body{padding:0}}</style></head><body><h1>Usuarios</h1><p>Listado filtrado · ${usuariosFiltrados.length} registros</p><table><thead><tr>${cabeceras}</tr></thead><tbody>${filas || `<tr><td colspan="${columnasExportables.length}">No hay datos</td></tr>`}</tbody></table></body></html>`;
  };

  const imprimir = () => {
    const ventana = window.open('', '_blank');
    if (!ventana) return window.alert('Permití las ventanas emergentes para imprimir el listado.');
    ventana.opener = null;
    ventana.document.write(contenidoImpresion());
    ventana.document.close();
    ventana.focus();
    ventana.print();
  };

  const exportarPdf = async () => {
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(16);
      doc.text('Usuarios', 14, 16);
      doc.setFontSize(9);
      doc.text(`${usuariosFiltrados.length} registros`, 14, 22);
      autoTable(doc, {
        startY: 27,
        head: [columnasExportables.map((columna) => columna.label)],
        body: usuariosFiltrados.map((usuario) => columnasExportables.map((columna) => String(valorColumna(usuario, columna.key)))),
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85] },
      });
      doc.save(`usuarios-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (error) {
      window.alert(`No se pudo crear el PDF: ${error.message}`);
    }
  };

  const handleEliminarUsuario = async (usuario) => {
    const nombreUsuario = usuario.nombre || usuario.nombre_usuario || 'este usuario';
    if (!(await confirmar(`El usuario "${nombreUsuario}" será eliminado permanentemente.`, {
      titulo: '¿Estás seguro?', textoConfirmar: 'Eliminar usuario', textoCancelar: 'Cancelar', peligroso: true,
    }))) return;

    try {
      const { data: resultado, error: errorFuncion } = await supabase.functions.invoke('delete-user', {
        body: { auth_user_id: usuario.auth_user_id || null, usuario_id: usuario.id, empresa_id: empresaId },
      });

      if (errorFuncion || resultado?.error) {
        let mensaje = resultado?.error;
        if (!mensaje && errorFuncion) {
          try {
            const cuerpoError = await errorFuncion.context.json();
            mensaje = cuerpoError.error || cuerpoError.message;
          } catch (_) {
            mensaje = errorFuncion.message;
          }
        }
        throw new Error(mensaje || 'No se pudo eliminar el usuario.');
      }

      setUsuarios((actuales) => actuales.filter((item) => item.id !== usuario.id));
      setUsuarioVer(null);
    } catch (error) {
      console.error('Error al eliminar usuario:', error.message);
      window.alert(`${t('deleteError')}: ${error.message}`);
    }
  };

  const abrirNuevo = () => {
    setUsuarioEditando(null);
    setMostrarFormulario(true);
  };

  if (mostrarFormulario) {
    return (
      <AgregarUsuario
        usuarioEditar={usuarioEditando}
        onGuardado={() => { setMostrarFormulario(false); setUsuarioEditando(null); cargarUsuarios(); }}
        onCancelar={() => { setMostrarFormulario(false); setUsuarioEditando(null); }}
      />
    );
  }

  const ubicacionDe = (usuario) => {
    if (usuario.todas_localizaciones !== false) return 'Todas las sucursales';
    const ubicacion = ubicaciones.find((item) => String(item.id) === String(usuario.ubicacion_id));
    return ubicacion ? `${ubicacion.nombre}${ubicacion.codigo_ubicacion ? ` (${ubicacion.codigo_ubicacion})` : ''}` : (usuario.ubicacion_id || 'Sucursal fija');
  };

  const seccionesDetalle = usuarioVer ? [
    { titulo: 'Acceso y permisos', icono: ShieldCheck, campos: [
      ['Nombre de usuario', usuarioVer.nombre_usuario], ['Email', usuarioVer.email], ['Rol', usuarioVer.roles?.nombre || 'Sin rol'],
      ['Estado', usuarioVer.activo === false ? 'Inactivo' : 'Activo'], ['Acceso al sistema', usuarioVer.permitir_acceso === false ? 'Deshabilitado' : 'Habilitado'],
      ['Sucursales', ubicacionDe(usuarioVer)], ['Comisión de venta', usuarioVer.comision_ventas != null ? `${usuarioVer.comision_ventas}%` : null],
      ['Descuento máximo', usuarioVer.descuento_max_ventas != null ? `${usuarioVer.descuento_max_ventas}%` : null],
    ] },
    { titulo: 'Contacto', icono: Mail, campos: [
      ['Teléfono móvil', usuarioVer.telefono_movil], ['Contacto alternativo', usuarioVer.telefono_alternativo],
      ['Contacto familiar', usuarioVer.contacto_familiar], ['Dirección actual', usuarioVer.direccion_actual], ['Dirección permanente', usuarioVer.direccion_permanente],
    ] },
    { titulo: 'Datos personales y RR. HH.', icono: UserRound, campos: [
      ['Fecha de nacimiento', usuarioVer.fecha_nacimiento], ['Género', usuarioVer.genero], ['Estado civil', usuarioVer.estado_civil],
      ['Grupo sanguíneo', usuarioVer.grupo_sanguineo], ['Departamento', usuarioVer.departamento], ['Designación', usuarioVer.designacion],
    ] },
    { titulo: 'Datos bancarios', icono: FileSpreadsheet, campos: [
      ['Titular de la cuenta', usuarioVer.banco_titular], ['Número de cuenta', usuarioVer.banco_numero_cuenta],
      ['Banco', usuarioVer.banco_nombre], ['Código del banco', usuarioVer.banco_codigo_id], ['Rama', usuarioVer.rama], ['Identificación fiscal', usuarioVer.identificacion_fiscal],
    ] },
  ] : [];

  return (
    <div className="min-h-full w-full bg-[#f4f6f9] p-4 font-sans text-slate-800">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h1 className="text-2xl font-bold text-slate-900">{t('users')}</h1>
        <span className="text-sm text-slate-500">{t('manageUsers')}</span>
      </div>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <h2 className="font-bold text-slate-800">{t('allUsers')}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{usuarios.length} usuarios registrados en esta empresa</p>
          </div>
          <button type="button" onClick={abrirNuevo} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#fd7e14] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#e86e04] focus:outline-none focus:ring-2 focus:ring-orange-300">
            <span aria-hidden="true" className="text-lg leading-none">+</span> {t('add')}
          </button>
        </div>

        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 xl:flex-row xl:items-center xl:justify-between">
          <label className="flex shrink-0 items-center gap-2 text-xs text-slate-600">
            <span>{t('show')}</span>
            <select value={porPagina} onChange={(evento) => { setPorPagina(evento.target.value === 'all' ? 'all' : Number(evento.target.value)); setPaginaActual(1); }} className="h-9 rounded border border-slate-300 bg-white px-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100">
              {[25, 50, 100, 200, 500, 1000].map((cantidad) => <option key={cantidad} value={cantidad}>{cantidad.toLocaleString('es-PY')}</option>)}
              <option value="all">Todas</option>
            </select>
            <span>{t('entries')}</span>
          </label>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={exportarCsv} disabled={!columnasExportables.length || cargando} className="inline-flex h-9 items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"><Download size={14} />{t('exportCsv')}</button>
            <button type="button" onClick={exportarExcel} disabled={!columnasExportables.length || cargando} className="inline-flex h-9 items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"><FileSpreadsheet size={14} />{t('exportExcel')}</button>
            <button type="button" onClick={imprimir} disabled={!columnasExportables.length || cargando} className="inline-flex h-9 items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"><Printer size={14} />{t('print')}</button>
            <div className="relative">
              <button type="button" aria-expanded={mostrarColumnas} onClick={() => setMostrarColumnas((visible) => !visible)} className={`inline-flex h-9 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition ${mostrarColumnas ? 'border-sky-300 bg-sky-50 text-sky-700' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}><Settings size={14} />{t('columnVisibility')}<ChevronDown size={13} /></button>
              {mostrarColumnas && (
                <div className="absolute right-0 z-30 mt-1 min-w-52 rounded-md border border-slate-200 bg-white p-2 shadow-lg">
                  <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Columnas visibles</p>
                  {COLUMNAS.map((columna) => (
                    <label key={columna.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
                      <input type="checkbox" checked={columnasVisibles[columna.key]} onChange={(evento) => setColumnasVisibles((actuales) => ({ ...actuales, [columna.key]: evento.target.checked }))} className="accent-sky-600" />
                      {columna.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <button type="button" onClick={exportarPdf} disabled={!columnasExportables.length || cargando} className="inline-flex h-9 items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"><FileText size={14} />{t('exportPdf')}</button>
          </div>

          <label className="relative w-full shrink-0 xl:w-60">
            <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
            <input type="search" value={busqueda} onChange={(evento) => { setBusqueda(evento.target.value); setPaginaActual(1); }} placeholder={`${t('search')} ...`} className="h-9 w-full rounded-full border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-100" />
          </label>
        </div>

        {errorCarga && (
          <div role="alert" className="mx-4 mt-4 flex items-start justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            <span>No se pudo cargar la lista de usuarios: {errorCarga}</span>
            <button type="button" onClick={cargarUsuarios} className="shrink-0 font-semibold underline">Reintentar</button>
          </div>
        )}

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
              <tr>
                {COLUMNAS.filter((columna) => columnasVisibles[columna.key]).map((columna) => (
                  <th key={columna.key} scope="col" className="border-r border-slate-200 px-3 py-3 last:border-r-0">
                    <button type="button" onClick={() => cambiarOrden(columna.key)} className="inline-flex items-center gap-1.5 text-left hover:text-sky-700">
                      {columna.label}
                      {orden.key === columna.key ? (orden.asc ? <ArrowUp size={13} /> : <ArrowDown size={13} />) : <span aria-hidden="true" className="text-slate-300">↕</span>}
                    </button>
                  </th>
                ))}
                <th scope="col" className="px-3 py-3 text-center">{t('action')}</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan={columnasExportables.length + 1} className="border-b border-slate-100 px-4 py-10 text-center text-slate-500">{t('loadingUsers')}</td></tr>
              ) : filasVisibles.length === 0 ? (
                <tr><td colSpan={columnasExportables.length + 1} className="border-b border-slate-100 px-4 py-10 text-center text-slate-500">{t('noData')}</td></tr>
              ) : filasVisibles.map((usuario, index) => (
                <tr key={usuario.id} className={`border-b border-slate-100 transition hover:bg-sky-50/50 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}`}>
                  {COLUMNAS.filter((columna) => columnasVisibles[columna.key]).map((columna) => (
                    <td key={columna.key} className="border-r border-slate-100 px-3 py-3 text-slate-700 last:border-r-0">
                      {columna.key === 'rol' ? (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{valorColumna(usuario, columna.key)}</span>
                      ) : columna.key === 'nombre_usuario' ? (
                        <span className="font-medium text-slate-800">{valorColumna(usuario, columna.key)}</span>
                      ) : valorColumna(usuario, columna.key)}
                    </td>
                  ))}
                  <td className="px-3 py-2.5">
                    <div className="flex min-w-max justify-center gap-1.5">
                      <button type="button" onClick={() => setUsuarioVer(usuario)} className="inline-flex h-8 items-center gap-1 rounded bg-[#11cdef] px-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-200"><Eye size={13} />{t('view')}</button>
                      <button type="button" onClick={() => { setUsuarioEditando(usuario); setMostrarFormulario(true); }} className="inline-flex h-8 items-center gap-1 rounded bg-[#fd7e14] px-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#e86e04] focus:outline-none focus:ring-2 focus:ring-orange-200"><Pencil size={13} />{t('edit')}</button>
                      <button type="button" onClick={() => handleEliminarUsuario(usuario)} className="inline-flex h-8 items-center gap-1 rounded bg-rose-600 px-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-200"><Trash2 size={13} />{t('delete')}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <span>{t('showing')} {inicio} {t('to')} {fin} {t('of')} {usuariosFiltrados.length} {t('entries')}</span>
          <div className="inline-flex self-start overflow-hidden rounded border border-slate-300 sm:self-auto">
            <button type="button" disabled={paginaSegura <= 1} onClick={() => setPaginaActual(Math.max(1, paginaSegura - 1))} className="inline-flex items-center gap-1 border-r border-slate-300 bg-white px-3 py-2 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"><ChevronLeft size={14} />{t('previous')}</button>
            <span aria-current="page" className="bg-sky-700 px-3 py-2 font-semibold text-white">{paginaSegura} / {totalPaginas}</span>
            <button type="button" disabled={paginaSegura >= totalPaginas} onClick={() => setPaginaActual(Math.min(totalPaginas, paginaSegura + 1))} className="inline-flex items-center gap-1 border-l border-slate-300 bg-white px-3 py-2 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300">{t('next')}<ChevronRight size={14} /></button>
          </div>
        </div>
      </section>

      {usuarioVer && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-3 sm:p-6" role="presentation" onMouseDown={(evento) => { if (evento.target === evento.currentTarget) setUsuarioVer(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="usuario-detalle-titulo" className="max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-700"><UserRound size={21} /></div>
                <div className="min-w-0">
                  <h2 id="usuario-detalle-titulo" className="truncate text-lg font-bold text-slate-900">{[usuarioVer.prefijo, usuarioVer.nombre, usuarioVer.apellido].filter(Boolean).join(' ') || usuarioVer.nombre_usuario || 'Usuario'}</h2>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-slate-500"><Mail size={13} />{usuarioVer.email || 'Sin email'}</p>
                </div>
              </div>
              <button type="button" aria-label="Cerrar" onClick={() => setUsuarioVer(null)} className="rounded-md p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"><X size={18} /></button>
            </header>
            <div className="max-h-[calc(92vh-150px)] space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-5">
              {seccionesDetalle.map((seccion) => {
                const campos = seccion.campos.filter(([, valor]) => valor !== null && valor !== undefined && String(valor).trim() !== '');
                if (!campos.length) return null;
                const Icono = seccion.icono;
                return (
                  <section key={seccion.titulo} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <h3 className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-800"><Icono size={16} className="text-sky-700" />{seccion.titulo}</h3>
                    <dl className="grid grid-cols-1 gap-x-5 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                      {campos.map(([etiqueta, valor]) => (
                        <div key={etiqueta} className="min-w-0">
                          <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{etiqueta}</dt>
                          <dd className="mt-1 break-words text-sm text-slate-800">{String(valor)}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                );
              })}
              {usuarioVer.ubicacion_id && (
                <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin size={13} />Ubicación asignada: {ubicacionDe(usuarioVer)}</p>
              )}
            </div>
            <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3">
              <button type="button" onClick={() => setUsuarioVer(null)} className="h-9 rounded-md border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">{t('close') || 'Cerrar'}</button>
              <button type="button" onClick={() => { setUsuarioEditando(usuarioVer); setUsuarioVer(null); setMostrarFormulario(true); }} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#fd7e14] px-4 text-sm font-semibold text-white hover:bg-[#e86e04]"><Pencil size={14} />{t('edit')}</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
};

export default Usuarios;
