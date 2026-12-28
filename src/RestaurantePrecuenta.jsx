import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Monitor, Printer } from 'lucide-react';
import { supabase } from './supabaseClient';
import './restaurante-precuenta.css';

const dinero = n => 'Gs. ' + Math.round(Number(n) || 0).toLocaleString('es-PY');
const importe = i => Number(i.subtotal ?? Number(i.precio_unitario || 0) * Number(i.cantidad || 0)) || 0;

export default function RestaurantePrecuenta({ cuenta, empresaId, empresaNombre, clienteNombre, onClose }) {
  const [impuestos, setImpuestos] = useState(null);
  const cerrarRef = useRef(onClose);
  const botonRef = useRef(null);
  cerrarRef.current = onClose;
  const pedidos = cuenta?.pedidos || [];
  const lineas = pedidos.flatMap(p => (Array.isArray(p.items) ? p.items : []).map((i, index) => ({
    ...i, clave: p.id + '-' + index, importe: importe(i)
  })));
  const ids = [...new Set(lineas.map(i => i.producto_id).filter(Boolean))].join(',');
  const total = pedidos.reduce((s,p) => s + Number(p.total || 0), 0);
  useEffect(() => {
    const anterior = document.activeElement;
    botonRef.current?.focus();
    const tecla = e => { if (e.key === 'Escape') cerrarRef.current(); };
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('keydown', tecla); anterior?.focus?.(); };
  }, []);
  useEffect(() => {
    setImpuestos(null);
    if (!empresaId || !ids) return;
    let activo = true;
    supabase.from('productos').select('id,iva,tipo_impuesto').eq('empresa_id', empresaId).in('id', ids.split(','))
      .then(({ data, error }) => { if (activo && !error) setImpuestos(new Map((data || []).map(p => [String(p.id), p]))); });
    return () => { activo = false; };
  }, [empresaId, ids]);
  if (!cuenta) return null;
  let iva = 0;
  let ivaConocido = Boolean(impuestos && lineas.length);
  const tasas = new Set();
  if (ivaConocido) for (const linea of lineas) {
    const producto = impuestos.get(String(linea.producto_id));
    const tasa = String(producto?.iva || '').match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (/exent/i.test(String(producto?.iva || ''))) { tasas.add('Exenta'); continue; }
    if (!producto || !tasa || (producto.tipo_impuesto && producto.tipo_impuesto !== 'Incluido')) { ivaConocido = false; break; }
    const porcentaje = Number(tasa[1].replace(',', '.'));
    tasas.add(porcentaje + '%');
    iva += linea.importe * porcentaje / (100 + porcentaje);
  }
  const fecha = new Date().toLocaleString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const mesa = cuenta.mesa_nombre || cuenta.mesa?.nombre || 'Mesa';
  return createPortal(<div className="rp-pre-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="rp-pre-dialog" role="dialog" aria-modal="true" aria-label="Pre-cuenta de mesa">
      <div className="rp-pre-aviso"><Monitor size={15}/> La pre-cuenta se imprime desde el navegador.</div>
      <article className="rp-pre-ticket">
        <header><strong>{empresaNombre || 'PyPos'}</strong><span>{fecha}</span><span>{mesa} · {pedidos[0]?.numero_pedido || ''}</span>{clienteNombre && clienteNombre !== 'Cliente Ocasional' && <span>Cliente: {clienteNombre}</span>}</header>
        <div className="rp-pre-lineas">{lineas.map(i => <div key={i.clave}><span>{i.cantidad}× {i.nombre}</span><b>{dinero(i.importe)}</b></div>)}</div>
        <div className="rp-pre-iva"><span>IVA {ivaConocido ? [...tasas].join(' / ') + ' (incluido)' : '(sin detalle)'}</span><b>{ivaConocido ? dinero(iva) : '—'}</b></div>
        <div className="rp-pre-total"><strong>TOTAL Gs.</strong><strong>{dinero(total)}</strong></div>
        <footer>Pre-cuenta — no válido como comprobante fiscal<br/>¡Gracias por su visita!<br/>PyPos · Sistema de gestión</footer>
      </article>
      <div className="rp-pre-acciones"><button ref={botonRef} type="button" onClick={() => window.print()}><Printer size={15}/> Imprimir</button><button type="button" onClick={onClose}>Cerrar</button></div>
    </section>
  </div>, document.body);
}
