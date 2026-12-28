import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Banknote, X } from 'lucide-react';
import './cobrar-aparte-mesa.css';

function CasillaComanda({ todas, alguna, disabled, onChange, children }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !todas && alguna; }, [todas, alguna]);
  return <label className="ca-comanda"><input ref={ref} type="checkbox" checked={todas} disabled={disabled} onChange={onChange}/>{children}</label>;
}

export default function CobrarAparteMesa({ mesa, pedidos, onCerrar, onContinuar }) {
  const [seleccion, setSeleccion] = useState({});
  const cerrar = useRef(onCerrar);
  const foco = useRef(null);
  cerrar.current = onCerrar;
  useEffect(() => {
    const anterior = document.activeElement;
    foco.current?.focus();
    const tecla = e => { if (e.key === 'Escape') cerrar.current(); };
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('keydown', tecla); anterior?.focus?.(); };
  }, []);
  const alternarLinea = (id, i) => setSeleccion(s => {
    const actual = s[id] || [];
    return { ...s, [id]: actual.includes(i) ? actual.filter(x => x !== i) : [...actual, i] };
  });
  const alternarComanda = p => setSeleccion(s => ({ ...s, [p.id]: (s[p.id] || []).length === p.items.length ? [] : p.items.map((_,i) => i) }));
  const continuar = () => {
    const detalle = pedidos.filter(p => p.estado === 'completado').flatMap(p => {
      const indices = seleccion[p.id] || [];
      const lineas = (p.items || []).flatMap((item, indice) => indices.includes(indice) ? [{ indice, item }] : []);
      return lineas.length ? [{ pedido_id: p.id, lineas }] : [];
    });
    if (detalle.length) onContinuar(detalle);
  };
  const haySeleccion = Object.values(seleccion).some(s => s.length);
  return createPortal(<div className="ca-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onCerrar(); }}>
    <section className="ca-dialog" role="dialog" aria-modal="true" aria-label={'Cobrar aparte en ' + (mesa?.nombre || 'Mesa')}>
      <header><strong>Cobrar aparte en {mesa?.nombre || 'Mesa'}</strong><button ref={foco} type="button" onClick={onCerrar} aria-label="Cerrar"><X size={18}/></button></header>
      <div className="ca-body"><p>Lo que elijas se cobra ahora. El resto sigue en la mesa. Si cerrás el cobro sin cobrar, la cuenta queda como estaba.</p>
        <h3>Qué se cobra aparte</h3>
        <div className="ca-lista">{pedidos.map((p, i) => {
          const items = Array.isArray(p.items) ? p.items : [];
          const indices = seleccion[p.id] || [];
          const listo = p.estado === 'completado';
          return <div className="ca-grupo" key={p.id}>
            <CasillaComanda todas={items.length > 0 && indices.length === items.length} alguna={indices.length > 0} disabled={!listo || !items.length} onChange={() => alternarComanda({ ...p, items })}>
              Comanda #{i+1} entera {!listo && <small>· En preparación</small>}
            </CasillaComanda>
            {items.map((item, j) => <label className="ca-item" key={j}><input type="checkbox" disabled={!listo} checked={indices.includes(j)} onChange={() => alternarLinea(p.id,j)}/><span>{item.nombre}</span><small>{item.cantidad}</small></label>)}
          </div>;
        })}</div>
      </div>
      <footer><button type="button" onClick={onCerrar}>Volver</button><button type="button" disabled={!haySeleccion} onClick={continuar}><Banknote size={15}/> Cobrar esto</button></footer>
    </section>
  </div>, document.body);
}

