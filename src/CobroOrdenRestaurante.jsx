import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Banknote, CheckCircle2, CreditCard, List, Printer, Repeat2, UserRound, Users, X } from 'lucide-react';
import './cobro-orden-restaurante.css';

const gs = (n) => 'Gs. ' + Number(n || 0).toLocaleString('es-PY', { maximumFractionDigits: 0 });
const metodos = ['Efectivo', 'Tarjeta', 'Transferencia'];
const repartir = (total, cantidad) => {
  const base = Math.floor(total / cantidad);
  const resto = total - base * cantidad;
  return Array.from({ length: cantidad }, (_, i) => ({ metodo: 'Efectivo', monto: String(base + (i < resto ? 1 : 0)) }));
};

export default function CobroOrdenRestaurante({ cuenta, items, total, clientes, cliente, onCliente, guardando, onCerrar, onConfirmar }) {
  const [modo, setModo] = useState('Juntos');
  const [personas, setPersonas] = useState(2);
  const [pagos, setPagos] = useState(() => repartir(total, 1));
  const [resumen, setResumen] = useState(false);
  const [credito, setCredito] = useState(false);
  const [clienteCredito, setClienteCredito] = useState(() => clientes.some(c => (c.nombre_empresa || c.nombre) === cliente) ? cliente : '');
  const [documento, setDocumento] = useState('Comprobante');
  const [error, setError] = useState('');
  const cerrarRef = useRef(null);
  const dialogoRef = useRef(null);
  cerrarRef.current = guardando ? null : onCerrar;
  useEffect(() => {
    const anterior = document.activeElement;
    dialogoRef.current?.focus();
    const tecla = (evento) => { if (evento.key === 'Escape') cerrarRef.current?.(); };
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('keydown', tecla); anterior?.focus?.(); };
  }, []);
  const cambiarModo = (nuevo, cantidad = personas) => {
    setModo(nuevo); setCredito(false); setError('');
    setPagos(repartir(total, nuevo === 'Juntos' ? 1 : cantidad));
  };
  const actualizar = (i, campo, valor) => setPagos((prev) => prev.map((p, j) => j === i ? { ...p, [campo]: valor } : p));
  const suma = pagos.reduce((n, p) => n + (Number(p.monto) || 0), 0);
  const noEfectivo = pagos.filter(p => p.metodo !== 'Efectivo').reduce((n, p) => n + (Number(p.monto) || 0), 0);
  const cambio = Math.max(0, suma - total);
  const valido = credito ? Boolean(clienteCredito) : pagos.length > 0 && pagos.every(p => p.monto !== '' && Number.isSafeInteger(Number(p.monto)) && Number(p.monto) >= 0)
    && suma >= total && noEfectivo <= total && cambio <= suma - noEfectivo;
  const confirmar = (imprimir) => {
    if (!valido || guardando) return;
    if (credito) return onConfirmar({ credito: true, imprimir });
    let restanteCambio = cambio;
    const filas = pagos.map(p => {
      const monto = Number(p.monto);
      const vuelto = p.metodo === 'Efectivo' ? Math.min(restanteCambio, monto) : 0;
      restanteCambio -= vuelto;
      return { moneda: 'PYG', cantidad: monto - vuelto, montoGs: monto - vuelto, tasa: 1, metodo: p.metodo };
    }).filter(p => p.montoGs > 0);
    const metodosUnicos = [...new Set(filas.map(p => p.metodo))];
    onConfirmar({ imprimir, resumen: { metodoPago: metodosUnicos.length > 1 ? 'Pago Múltiple' : metodosUnicos[0] || 'Efectivo',
      montoPagadoGs: total, saldoPendienteGs: 0, montoVueltoGs: cambio, montoVueltoEntregadoGs: cambio,
      metodoVuelto: 'Efectivo', filas, notaPagos: cambio ? `Vuelto ${gs(cambio)}` : null } });
  };
  const preCuenta = () => {
    const ventana = window.open('', '_blank', 'width=420,height=650');
    if (!ventana) { setError('Permití las ventanas emergentes para imprimir la pre-cuenta.'); return; }
    const doc = ventana.document;
    doc.title = 'Pre-cuenta';
    const contenido = doc.createElement('pre');
    contenido.style.cssText = 'font:14px monospace;white-space:pre-wrap;padding:16px';
    contenido.textContent = ['PRE-CUENTA · ' + (cuenta.mesa_nombre || 'Mesa'), cuenta.numero_pedido,
      ...items.map(i => `${i.cantidad} × ${i.nombre}  ${gs(i.qr_subtotal_fijo ?? Number(i.precio_venta) * Number(i.cantidad))}`),
      '', 'TOTAL ' + gs(total), 'Documento interno'].join('\n');
    doc.body.replaceChildren(contenido);
    ventana.focus(); ventana.print();
  };
  const lineas = resumen ? Object.values(items.reduce((acc, item) => {
    const key = String(item.id);
    if (!acc[key]) acc[key] = { ...item, cantidad: 0, qr_subtotal_fijo: 0 };
    acc[key].cantidad += Number(item.cantidad);
    acc[key].qr_subtotal_fijo += Number(item.qr_subtotal_fijo ?? Number(item.precio_venta) * Number(item.cantidad));
    return acc;
  }, {})) : items;
  return createPortal(<div className="cobro-orden-overlay" role="presentation">
    <section ref={dialogoRef} tabIndex={-1} className="cobro-orden-dialogo" role="dialog" aria-modal="true" aria-labelledby="cobro-orden-titulo">
      <header className="cobro-orden-barra"><span>COBRO DE ORDEN <small>Solo guaraníes</small></span><button type="button" onClick={onCerrar} disabled={guardando} aria-label="Cerrar cobro"><X size={20}/></button></header>
      <div className="cobro-orden-cuerpo">
        <main className="cobro-orden-detalle">
          <div className="cobro-orden-titulo"><h2 id="cobro-orden-titulo">{cuenta.mesa_nombre || 'Mesa'}</h2><span>Por cobrar</span></div>
          <p className="cobro-orden-referencia">{cuenta.numero_pedido}</p>
          <div className="cobro-orden-cliente"><UserRound size={16}/><span>Cliente</span><strong>{cliente || cuenta.cliente_nombre || 'Cliente Ocasional'}</strong></div>
          <div className="cobro-orden-resumen"><button type="button" aria-pressed={resumen} onClick={() => setResumen(!resumen)}><List size={14}/> Resumen</button></div>
          <div>{lineas.map((item, i) => <div className="cobro-orden-linea" key={item.pos_line_key || i}>
            <div><strong>{item.nombre}</strong><small>Entregado</small></div><span>{item.cantidad}×</span>
            <b>{gs(item.qr_subtotal_fijo ?? Number(item.precio_venta) * Number(item.cantidad))}</b>
          </div>)}</div>
        </main>
        <aside className="cobro-orden-pagos">
          <div className="cobro-orden-pagos-scroll">
          <div className="cobro-orden-total"><div><span>Subtotal ({items.reduce((n, i) => n + Number(i.cantidad || 0), 0)} ítems)</span><b>{gs(total)}</b></div><div><span>IVA (incluido)</span><b>{cuenta.ivaIncluido == null ? 'Sin detalle' : gs(cuenta.ivaIncluido)}</b></div><div className="cobro-orden-total-final"><strong>TOTAL</strong><b>{gs(total)}</b></div></div>
          <h3>Dividir la cuenta</h3>
          <div className="cobro-orden-grupo">{['Juntos', 'Por personas', 'Partes iguales', 'Personalizada'].map(op => <button key={op} type="button" className={modo === op && !credito ? 'activo' : ''} onClick={() => cambiarModo(op)} disabled={guardando}>{op}</button>)}</div>
          {modo !== 'Juntos' && !credito && <label className="cobro-orden-personas"><Users size={14}/> Personas <input type="number" min="2" max="30" value={personas} onChange={e => { const n = Math.max(2, Math.min(30, Math.trunc(Number(e.target.value) || 2))); setPersonas(n); cambiarModo(modo, n); }}/></label>}
          <h3>Documento a emitir</h3>
          <button type="button" className="cobro-orden-documento" aria-pressed={documento === 'Comprobante'} onClick={() => setDocumento('Comprobante')}>Comprobante</button>
          <p className="cobro-orden-nota">Nota interna (no fiscal)</p>
          <h3>Forma de pago</h3>
          <div className="cobro-orden-metodos">{[...metodos, 'Crédito'].map((m, i) => {
            const Icon = [Banknote, CreditCard, Repeat2, Users][i];
            return <button type="button" key={m} disabled={guardando} className={(credito ? m === 'Crédito' : !credito && pagos.length === 1 && pagos[0].metodo === m) ? 'seleccionado' : ''} onClick={() => {
              setError('');
              if (m === 'Crédito') { setCredito(true); return; }
              setCredito(false); setPagos([{ metodo: m, monto: String(total) }]); setModo('Juntos');
            }}><Icon size={15}/> {m === 'Crédito' ? m : 'Gs ' + m}</button>;
          })}</div>
          {credito ? <label className="cobro-orden-personas">Cliente a crédito<select value={clienteCredito} onChange={e => { setClienteCredito(e.target.value); onCliente(e.target.value); }}><option value="">Seleccionar cliente</option>{clientes.map(c => { const nombre = c.nombre_empresa || c.nombre; return <option key={c.id} value={nombre}>{nombre}</option>; })}</select></label> :
          <><button type="button" className="cobro-orden-agregar" disabled={guardando} onClick={() => { setModo('Personalizada'); setPagos(p => [...p, { metodo: 'Efectivo', monto: String(Math.max(0, total - suma)) }]); }}>+ Agregar otro medio de pago</button>
          <div className="cobro-orden-lista-pagos">{pagos.map((p, i) => <div className="cobro-orden-pago" key={i}>
            {modo !== 'Juntos' && <small>Parte {i + 1}</small>}<div><span>Gs</span><select aria-label={`Método de pago ${i + 1}`} value={p.metodo} onChange={e => actualizar(i, 'metodo', e.target.value)}>{metodos.map(m => <option key={m}>{m}</option>)}</select>
            <input aria-label={`Monto de pago ${i + 1}`} type="number" min="0" step="1" readOnly={modo === 'Partes iguales'} value={p.monto} onChange={e => actualizar(i, 'monto', e.target.value)}/>
            <button type="button" aria-label={`Quitar pago ${i + 1}`} disabled={pagos.length === 1 || modo === 'Partes iguales' || guardando} onClick={() => setPagos(prev => prev.filter((_, j) => i !== j))}>×</button></div>
          </div>)}</div></>}
          <button type="button" className="cobro-orden-precuenta" onClick={preCuenta}><Printer size={15}/> Pre-cuenta (para el cliente)</button>
          </div>
          <footer className="cobro-orden-acciones">
          <div className={'cobro-orden-estado ' + (valido ? 'completo' : '')}><CheckCircle2 size={16}/><span><b>{credito ? 'Venta a crédito' : valido ? 'Pago completo' : 'Pago pendiente'}</b><small>{credito ? 'Se registrará el saldo del cliente' : cambio > 0 ? 'Vuelto: ' + gs(cambio) : 'A caja: ' + gs(Math.min(suma, total))}</small></span></div>
          {error && <p role="alert" className="cobro-orden-nota">{error}</p>}
          <button type="button" className="cobro-orden-confirmar" disabled={!valido || guardando} onClick={() => confirmar(true)}><Printer size={16}/> {guardando ? 'Registrando…' : 'Cobrar e imprimir'}</button>
          <button type="button" className="cobro-orden-sin-imprimir" disabled={!valido || guardando} onClick={() => confirmar(false)}><CheckCircle2 size={16}/> Cobrar sin imprimir</button>
          </footer>
        </aside>
      </div>
    </section>
  </div>, document.body);
}
