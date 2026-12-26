import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Clock3, FileText, LockKeyhole, Pencil, Printer, RefreshCw, Wallet } from 'lucide-react';
import { supabase } from './supabaseClient';
import { useEmpresaInfo } from './utils/useEmpresa';
import { generateReceipt } from './utils/generateReceipt';
import CierreCaja from './CierreCaja';
import DetalleCaja from './DetalleCaja';
import './restaurante-turno.css';

const gs = (n) => `Gs. ${Math.round(Number(n) || 0).toLocaleString('es-PY')}`;
const fecha = (v) => v ? new Date(v).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const hora = (v) => v ? new Date(v).toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' }) : '—';
const duracion = (v, ahora) => {
  const minutos = Math.max(0, Math.floor((ahora - new Date(v).getTime()) / 60000));
  if (!Number.isFinite(minutos)) return '—';
  return `${Math.floor(minutos / 1440)} d ${Math.floor(minutos % 1440 / 60)} h ${minutos % 60} min`;
};
const valido = (v) => !['anulada', 'devuelta', 'cotizacion', 'cotización', 'pendiente'].includes(String(v.estado_pago || '').toLowerCase());
const metodo = (v) => {
  const s = String(v || '').toLowerCase();
  if (s.includes('efectivo') || s.includes('contado')) return 'Efectivo';
  if (s.includes('tarjeta')) return 'Tarjeta';
  if (s.includes('transfer')) return 'Transferencia bancaria';
  if (s.includes('crédito') || s.includes('credito')) return 'Crédito';
  return v || 'Otros';
};
async function todas(crearConsulta) {
  const resultado = [];
  for (let inicio = 0; ; inicio += 500) {
    const { data, error } = await crearConsulta().range(inicio, inicio + 499);
    if (error) throw error;
    resultado.push(...(data || []));
    if (!data || data.length < 500) return resultado;
  }
}
async function porLotes(ids, crearConsulta) {
  const resultados = [];
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100);
    resultados.push(...await todas(() => crearConsulta(lote)));
  }
  return resultados;
}

export default function RestauranteTurno({ cajaInfo, session, perfilUsuario, onCierreCaja, onIrOrdenes }) {
  const empresa = useEmpresaInfo();
  const empresaId = empresa.id;
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [ahora, setAhora] = useState(Date.now());
  const [dialogo, setDialogo] = useState('');
  const [cajas, setCajas] = useState([]);
  const [cajaDetalle, setCajaDetalle] = useState(null);
  const [ventaActiva, setVentaActiva] = useState(null);
  const [edicion, setEdicion] = useState({});
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorAccion, setErrorAccion] = useState('');

  const cargar = useCallback(async () => {
    if (!empresaId || !cajaInfo?.id) return;
    setCargando(true); setError('');
    try {
      const avisos = [];
      const opcional = async (nombre, tarea, alternativa = []) => {
        try { return await tarea(); }
        catch (e) { avisos.push(`${nombre} no disponible: ${e.message || 'error de consulta'}`); return alternativa; }
      };
      const ventas = await todas(() => supabase.from('ventas').select('*').eq('empresa_id', empresaId).eq('caja_id', cajaInfo.id).order('id'));
      const ids = ventas.filter(valido).map(v => v.id);
      const [detalles, cobros, historial, sucursal] = await Promise.all([
        opcional('Detalle de ventas', () => porLotes(ids, lote => supabase.from('detalle_ventas').select('*').eq('empresa_id', empresaId).in('venta_id', lote).order('id'))),
        opcional('Vínculos de mesas', () => porLotes(ids.map(String), lote => supabase.from('pedidos_qr_ventas').select('pedido_id,venta_id').eq('empresa_id', empresaId).in('venta_id', lote).order('pedido_id')), null),
        opcional('Historial de cajas', () => todas(() => { let q = supabase.from('caja_registros').select('*').eq('empresa_id', empresaId).order('fecha_apertura', { ascending: false }).order('id'); if (cajaInfo.ubicacion_id) q = q.eq('ubicacion_id', cajaInfo.ubicacion_id); return q; })),
        opcional('Sucursal', async () => { if (!cajaInfo.ubicacion_id) return null; const r = await supabase.from('ubicaciones_comerciales').select('nombre').eq('empresa_id', empresaId).eq('id', cajaInfo.ubicacion_id).maybeSingle(); if (r.error) throw r.error; return r.data; }, null),
      ]);
      const productos = await opcional('Categorías', () => porLotes([...new Set(detalles.map(d => d.producto_id).filter(Boolean))], lote => supabase.from('productos').select('id,categoria').eq('empresa_id', empresaId).in('id', lote).order('id')));
      let pedidosQuery = () => { let q = supabase.from('pedidos').select('id,mesa_id,mesa_nombre,estado,origen').eq('empresa_id', empresaId).eq('origen', 'catalogo_qr_mesa').in('estado', ['pendiente', 'en_preparacion', 'completado']).order('id'); if (cajaInfo.ubicacion_id) q = q.eq('ubicacion_id', cajaInfo.ubicacion_id); return q; };
      const pedidos = await opcional('Mesas pendientes', () => todas(pedidosQuery), null);
      const pagosPedidos = pedidos && await opcional('Cobros de mesas', () => porLotes(pedidos.map(p => p.id), lote => supabase.from('pedidos_qr_ventas').select('pedido_id').eq('empresa_id', empresaId).in('pedido_id', lote).order('pedido_id')), null);
      const pagados = new Set((pagosPedidos || []).map(p => p.pedido_id));
      const mesasPendientes = pagosPedidos ? new Set(pedidos.filter(p => !pagados.has(p.id)).map(p => p.mesa_id).filter(Boolean)).size : null;
      const idsMesa = new Set((pedidos || []).map(p => p.id));
      const cobrosMesa = cobros && pedidos ? cobros.filter(c => idsMesa.has(c.pedido_id)) : null;
      setDatos({ ventas: ventas.filter(valido), detalles, cobros: cobrosMesa, productos, mesasPendientes, avisos, sucursal: sucursal?.nombre || empresa.nombre || 'Sucursal' });
      setCajas(historial);
    } catch (e) { setDatos(null); setError(e.message || 'No se pudieron cargar los datos del turno.'); }
    finally { setCargando(false); }
  }, [empresaId, cajaInfo?.id, cajaInfo?.ubicacion_id, empresa.nombre]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { const timer = window.setInterval(() => setAhora(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
  const resumen = useMemo(() => {
    const ventas = datos?.ventas || [];
    const total = ventas.reduce((n, v) => n + Number(v.total || 0), 0);
    const categoriasProducto = new Map((datos?.productos || []).map(p => [String(p.id), p.categoria]));
    const categorias = new Map();
    let items = 0;
    for (const d of datos?.detalles || []) {
      const cantidad = Number(d.cantidad || 0); items += cantidad;
      const nombre = categoriasProducto.get(String(d.producto_id)) || 'Sin categoría';
      const fila = categorias.get(nombre) || { nombre, cantidad: 0, total: 0 };
      fila.cantidad += cantidad; fila.total += Number(d.subtotal ?? Number(d.precio_unitario || 0) * cantidad); categorias.set(nombre, fila);
    }
    const pagos = new Map();
    for (const v of ventas) {
      const lineas = Array.isArray(v.detalle_pagos) && v.detalle_pagos.length ? v.detalle_pagos : null;
      if (lineas) for (const p of lineas) { const m = metodo(p.metodo_pago || p.metodo); pagos.set(m, (pagos.get(m) || 0) + Number(p.monto_gs ?? p.monto ?? 0)); }
      else { const m = metodo(v.metodo_pago); pagos.set(m, (pagos.get(m) || 0) + Number(v.total || 0)); }
    }
    const ventasMesa = new Set((datos?.cobros || []).map(c => String(c.venta_id)));
    const mesas = ventas.filter(v => ventasMesa.has(String(v.id))).length;
    return { total, items, mesas: datos?.cobros === null ? null : mesas, externas: datos?.cobros === null ? null : ventas.length - mesas, categorias: [...categorias.values()].sort((a,b) => b.total-a.total), pagos: [...pagos].sort((a,b) => b[1]-a[1]), ticket: ventas.length ? total / ventas.length : 0 };
  }, [datos]);
  const abrir = (tipo, venta = null) => { setErrorAccion(''); setVentaActiva(venta); setMotivo(''); setEdicion({ cliente: venta?.cliente || '', personal_servicio: venta?.personal_servicio || '', nota_venta: venta?.nota_venta || '' }); setDialogo(tipo); };
  const imprimirVenta = async (venta) => {
    try {
      const items = (datos?.detalles || []).filter(d => String(d.venta_id) === String(venta.id));
      generateReceipt({ ...venta, items }, empresa, '80mm', true);
    } catch (e) { setError(e.message || 'No se pudo imprimir el comprobante.'); }
  };
  const guardarAccion = async () => {
    if (!ventaActiva || guardando) return;
    setGuardando(true); setErrorAccion('');
    try {
      const { error: fallo } = dialogo === 'anular'
        ? await supabase.rpc('anular_venta', { p_venta_id: ventaActiva.id, p_empresa_id: empresaId, p_motivo: motivo || null })
        : await supabase.from('ventas').update(edicion).eq('id', ventaActiva.id).eq('empresa_id', empresaId);
      if (fallo) throw fallo;
      setDialogo(''); await cargar();
    } catch (e) { setErrorAccion(e.message || 'No se pudo completar la operación.'); }
    finally { setGuardando(false); }
  };
  const imprimirResumen = () => window.print();
  const indicadores = [
    ['Venta total', gs(resumen.total), datos?.ventas.length ? `${datos.ventas.length} ventas · IVA sin desglose` : 'Ventas del turno'], ['Mesas servidas', resumen.mesas ?? '—', 'Ventas de mesa cobradas'],
    ['Órdenes externas', resumen.externas ?? '—', 'Ventas sin mesa'], ['Ítems vendidos', resumen.items, 'Unidades registradas'],
    ['Ticket promedio', gs(resumen.ticket), 'Por venta'], ['Fondo inicial', gs(cajaInfo?.saldo_inicial), 'Efectivo de apertura'],
  ];
  return <div className="rt-turno">
    <div className="rt-toolbar"><strong><Clock3 size={15}/> Turno / Caja</strong><div><button onClick={cargar} disabled={cargando}><RefreshCw size={14}/> Actualizar</button><button onClick={() => abrir('cajas')}><Wallet size={14}/> Cajas</button></div></div>
    <div className="rt-content">
      <div className="rt-heading"><div><h2>Turno #{cajaInfo?.id}</h2><p>Abierto: {fecha(cajaInfo?.fecha_apertura)} · Duración: {duracion(cajaInfo?.fecha_apertura, ahora)} · Cajero: {cajaInfo?.usuario || perfilUsuario?.nombre || 'Usuario'} · {datos?.sucursal || empresa.nombre || 'Sucursal'}</p></div>
        <div className="rt-heading-actions"><span className="rt-badge">● Turno abierto</span><button onClick={() => abrir('resumen')} disabled={!datos}><FileText size={14}/> Resumen parcial</button><button className="rt-danger" disabled={!datos || datos.mesasPendientes > 0 || cargando} onClick={() => abrir('cerrar')}><LockKeyhole size={14}/> Cerrar caja</button><button onClick={imprimirResumen}><Printer size={14}/> Imprimir</button></div>
      </div>
      {ahora - new Date(cajaInfo?.fecha_apertura).getTime() > 86400000 && <div className="rt-warning">◷ La caja lleva abierta {duracion(cajaInfo.fecha_apertura, ahora)}. Revisá el arqueo antes de cerrar el turno.</div>}
      {datos?.mesasPendientes > 0 && <div className="rt-warning">⚠ Hay {datos.mesasPendientes} mesa(s) sin cobrar. <button onClick={onIrOrdenes}>Revisar órdenes</button> antes de cerrar la caja.</div>}
      {error && <div className="rt-warning" role="alert">{error} <button onClick={cargar}>Reintentar</button></div>}
      {datos?.avisos.length > 0 && <div className="rt-warning" role="status">{datos.avisos.join(' · ')}</div>}
      {!datos ? <p className="rt-empty">{cargando ? 'Cargando datos del turno…' : 'No hay datos disponibles del turno.'}</p> : <>
        <div className="rt-metrics">{indicadores.map(([titulo, valor, nota], i) => <article key={titulo} className={'rt-metric rt-metric-' + i}><h3>{titulo}</h3><strong>{valor}</strong><small>{nota}</small></article>)}</div>
        <div className="rt-panels"><section className="rt-panel"><h3>Ventas por categoría</h3><div className="rt-table-wrap"><table><thead><tr><th>Categoría</th><th>Cant.</th><th>Total</th><th>%</th></tr></thead><tbody>{resumen.categorias.map(c => <tr key={c.nombre}><td>{c.nombre}</td><td>{c.cantidad}</td><td>{gs(c.total)}</td><td>{resumen.categorias.reduce((n,x) => n+x.total,0) ? Math.round(c.total / resumen.categorias.reduce((n,x) => n+x.total,0)*100) : 0}%</td></tr>)}</tbody><tfoot><tr><td>Total</td><td>{resumen.items}</td><td>{gs(resumen.categorias.reduce((n,c) => n+c.total,0))}</td><td>{resumen.categorias.length ? '100%' : '0%'}</td></tr></tfoot></table></div></section>
          <section className="rt-panel"><h3>Métodos de pago</h3><div className="rt-bar">{resumen.pagos.map(([m,n], i) => <span key={m} style={{ width: `${resumen.total ? Math.max(0, n / resumen.total * 100) : 0}%`, background: ['#e39a17','#3b82f6','#14a899','#8b5cf6'][i%4] }}/>)}</div>
            <table><thead><tr><th>Moneda / método</th><th>Total Gs.</th><th>%</th></tr></thead><tbody><tr><td>Guaraníes (GS)</td><td>{gs(resumen.total)}</td><td>{resumen.total ? '100%' : '0%'}</td></tr>{resumen.pagos.map(([m,n]) => <tr key={m}><td>↳ {m}</td><td>{gs(n)}</td><td>{resumen.total ? Math.round(n/resumen.total*100) : 0}%</td></tr>)}</tbody><tfoot><tr><td>Total</td><td>{gs(resumen.total)}</td><td>{resumen.total ? '100%' : '0%'}</td></tr></tfoot></table></section></div>
        <section className="rt-panel"><h3>Últimas ventas del turno</h3><div className="rt-table-wrap"><table><thead><tr><th>Hora</th><th>Número</th><th>Mesa / tipo</th><th>Total</th><th>Acciones</th></tr></thead><tbody>{[...datos.ventas].sort((a,b) => new Date(b.fecha)-new Date(a.fecha)).map(v => <tr key={v.id}><td>{hora(v.fecha)}</td><td><b>{v.numero_factura || v.id}</b><small>Comprobante</small></td><td>{datos.cobros?.some(c => String(c.venta_id) === String(v.id)) ? 'Mesa' : 'Venta'}<small>{v.cliente || 'Cliente ocasional'}</small></td><td>{gs(v.total)}</td><td><div className="rt-row-actions"><button aria-label={`Imprimir venta ${v.id}`} onClick={() => imprimirVenta(v)}><Printer size={15}/></button><button aria-label={`Editar venta ${v.id}`} onClick={() => abrir('editar', v)}><Pencil size={15}/></button><button aria-label={`Anular venta ${v.id}`} onClick={() => abrir('anular', v)}><Ban size={15}/></button></div></td></tr>)}</tbody></table>{!datos.ventas.length && <p className="rt-empty">No hay ventas en este turno.</p>}</div></section>
        <section className="rt-history"><h3>Actividad por personal</h3>{[...datos.ventas.reduce((map,v) => { const nombre = v.personal_servicio || v.usuario_nombre || 'Sin asignar'; const a = map.get(nombre) || { cantidad: 0, total: 0 }; a.cantidad++; a.total += Number(v.total || 0); map.set(nombre,a); return map; }, new Map())].map(([nombre,a]) => <div className="rt-history-row" key={nombre}><b>{nombre}</b><span>{a.cantidad} ventas · {gs(a.total)}</span></div>)}</section>
        <section className="rt-history"><h3>Historial de cierres</h3>{cajas.some(c => c.estado === 'Cerrada') ? cajas.filter(c => c.estado === 'Cerrada').map(c => <div className="rt-history-row" key={c.id}><div><b><LockKeyhole size={13}/> Caja #{c.id} — {fecha(c.fecha_cierre)}</b><small>Cajero: {c.usuario || 'Usuario'} · <button onClick={() => setCajaDetalle(c)}>Ver reporte</button></small></div><span>{gs(c.saldo_final ?? c.conteo_real)}</span></div>) : <p className="rt-empty">No hay cierres anteriores en esta sucursal.</p>}</section>
      </>}
    </div>
    {dialogo === 'cerrar' && <CierreCaja cajaInfo={cajaInfo} session={session} perfilUsuario={perfilUsuario} onClose={() => setDialogo('')} onCierreConfirmado={r => { setDialogo(''); onCierreCaja?.(r); }}/>}
    {cajaDetalle && <DetalleCaja cajaInfo={cajaDetalle} empresaId={empresaId} nombreEmpresa={datos?.sucursal} session={session} onClose={() => setCajaDetalle(null)}/>}
    {dialogo && dialogo !== 'cerrar' && <div className="rt-overlay" role="presentation"><section className="rt-dialog" role="dialog" aria-modal="true" aria-label="Detalle del turno"><h2>{{ cajas: 'Cajas de la sucursal', resumen: 'Resumen parcial', editar: 'Editar venta', anular: 'Anular venta' }[dialogo]}</h2>
      {dialogo === 'cajas' && <div className="rt-dialog-list">{cajas.length ? cajas.map(c => <button key={c.id} onClick={() => { setDialogo(''); setCajaDetalle(c); }}>Caja #{c.id} · {c.estado} · {fecha(c.fecha_cierre || c.fecha_apertura)} · Ver reporte</button>) : <p>No hay cajas registradas.</p>}</div>}
      {dialogo === 'resumen' && <div className="rt-dialog-list"><p>Venta total <b>{gs(resumen.total)}</b></p><p>Ventas <b>{datos?.ventas.length || 0}</b></p><p>Ítems <b>{resumen.items}</b></p>{resumen.pagos.map(([m,n]) => <p key={m}>{m} <b>{gs(n)}</b></p>)}</div>}
      {dialogo === 'editar' && <div className="rt-dialog-list">{[['cliente','Cliente'],['personal_servicio','Personal de servicio'],['nota_venta','Nota de venta']].map(([k,l]) => <label key={k}>{l}<input value={edicion[k] || ''} onChange={e => setEdicion(p => ({ ...p, [k]: e.target.value }))}/></label>)}</div>}
      {dialogo === 'anular' && <div className="rt-dialog-list"><p>Se anulará la venta #{ventaActiva?.id}. Confirmá solo si corresponde.</p><label>Motivo<input value={motivo} onChange={e => setMotivo(e.target.value)}/></label></div>}
      {errorAccion && <p role="alert">{errorAccion}</p>}<div className="rt-dialog-actions"><button disabled={guardando} onClick={() => setDialogo('')}>Cerrar</button>{['editar','anular'].includes(dialogo) && <button disabled={guardando} onClick={guardarAccion}>{guardando ? 'Guardando…' : dialogo === 'anular' ? 'Confirmar anulación' : 'Guardar cambios'}</button>}{dialogo === 'resumen' && <button onClick={imprimirResumen}>Imprimir</button>}</div>
    </section></div>}
  </div>;
}
