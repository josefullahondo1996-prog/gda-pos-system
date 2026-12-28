import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bike, LayoutGrid, LoaderCircle, ShoppingBag, Table2, Users, X } from 'lucide-react';
import './selector-destino-restaurante.css';

const gs = n => `Gs. ${Math.round(Number(n) || 0).toLocaleString('es-PY')}`;
const tiempo = pedidos => {
  const inicio = Math.min(...pedidos.map(p => new Date(p.creado_en).getTime()).filter(Number.isFinite));
  if (!Number.isFinite(inicio)) return '';
  const minutos = Math.max(0, Math.floor((Date.now() - inicio) / 60000));
  return `${Math.floor(minutos / 60)}h ${minutos % 60}m`;
};

export default function SelectorDestinoRestaurante({ mesas, grupos, pedidosPorMesa, pedidosMios, mesaId, cargando, error, sinCatalogo, onElegir, onCerrar, onMapa, onReintentar }) {
  const [filtro, setFiltro] = useState('todas');
  const [busqueda, setBusqueda] = useState('');
  const dialogo = useRef(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => {
    const anterior = document.activeElement;
    dialogo.current?.focus();
    const tecla = e => { if (e.key === 'Escape') cerrar.current(); };
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('keydown', tecla); anterior?.focus?.(); };
  }, []);
  const estado = mesa => {
    const pedidos = pedidosPorMesa.get(String(mesa.id)) || [];
    return { pedidos, ocupada: pedidos.length > 0, mia: pedidos.some(p => pedidosMios.has(String(p.id))), lista: pedidos.length > 0 && pedidos.every(p => p.estado === 'completado') };
  };
  const ocupadas = mesas.filter(m => estado(m).ocupada).length;
  const gruposFiltrados = useMemo(() => {
    const agrupadas = new Map();
    const texto = busqueda.trim().toLocaleLowerCase('es');
    mesas.filter(m => {
      const e = estado(m);
      return String(m.nombre || '').toLocaleLowerCase('es').includes(texto) && (filtro === 'todas' || (filtro === 'libres' && !e.ocupada) || (filtro === 'ocupadas' && e.ocupada) || (filtro === 'mias' && e.mia));
    }).forEach(m => {
      const grupo = grupos.find(g => String(g.id) === String(m.grupo_id));
      const id = grupo?.id || 'principal';
      if (!agrupadas.has(id)) agrupadas.set(id, { nombre: grupo?.nombre || 'Salón principal', orden: grupo?.orden ?? 999999, mesas: [] });
      agrupadas.get(id).mesas.push(m);
    });
    return [...agrupadas.values()].sort((a,b) => a.orden-b.orden || a.nombre.localeCompare(b.nombre, 'es')).map(g => ({ ...g, mesas: g.mesas.sort((a,b) => (a.orden || 0)-(b.orden || 0) || String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true })) }));
  }, [mesas, grupos, pedidosPorMesa, pedidosMios, filtro, busqueda]);
  return createPortal(<div className="sd-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onCerrar(); }}>
    <section ref={dialogo} tabIndex={-1} className="sd-dialog" role="dialog" aria-modal="true" aria-labelledby="sd-titulo">
      <header className="sd-header"><span className="sd-header-icon"><Utensilios/></span><div><h2 id="sd-titulo">¿Dónde va este pedido?</h2><p>{cargando || error ? 'Estado de mesas pendiente' : `${mesas.length - ocupadas} libres · ${ocupadas} ocupadas`}</p></div><button type="button" onClick={onCerrar} aria-label="Cerrar selector"><X size={18}/></button></header>
      <div className="sd-body">
        <div className="sd-destinos"><button type="button" onClick={() => onElegir('retiro')}><span><ShoppingBag size={20}/></span><div><b>Para llevar</b><small>Retira en mostrador</small></div></button><button type="button" onClick={() => onElegir('delivery')}><span><Bike size={20}/></span><div><b>Delivery</b><small>Envío a domicilio</small></div></button></div>
        <div className="sd-label">Mesas <b>{mesas.length}</b></div>
        <div className="sd-filtros"><input aria-label="Buscar mesa" placeholder="Buscar mesa... (ej. 12)" value={busqueda} onChange={e => setBusqueda(e.target.value)}/><div>{[['todas','Todas'],['libres','Libres'],['ocupadas','Ocupadas'],['mias','Mías']].map(([id,nombre]) => <button key={id} type="button" title={id === 'mias' ? 'Comandas enviadas por vos en esta sesión' : undefined} aria-pressed={filtro === id} onClick={() => setFiltro(id)}>{nombre}</button>)}</div></div>
        {cargando ? <p className="sd-mensaje"><LoaderCircle size={16} className="animate-spin"/> Cargando estado de mesas…</p> : error ? <p className="sd-mensaje" role="alert">{error} <button onClick={onReintentar}>Reintentar</button></p> : sinCatalogo ? <p className="sd-mensaje">Configurá un catálogo activo para ver las mesas.</p> : gruposFiltrados.length ? gruposFiltrados.map(g => <section className="sd-grupo" key={g.nombre}><h3>{g.nombre}</h3><div className="sd-mesas">{g.mesas.map(m => {
          const { pedidos, ocupada, lista } = estado(m);
          const capacidad = Number(m.capacidad || 0);
          return <button type="button" key={m.id} className={'sd-mesa ' + (ocupada ? 'ocupada' : 'libre') + (String(mesaId) === String(m.id) ? ' elegida' : '')} onClick={() => onElegir('mesa', m)}>
            <span className="sd-mesa-top"><b>{m.nombre}</b>{capacidad > 0 && <small><Users size={11}/>{capacidad}</small>}</span>
            <strong>{ocupada ? lista ? 'Por cobrar' : 'Ocupada' : 'Libre'}</strong>
            {ocupada && <><small>{tiempo(pedidos)}</small><em>{gs(pedidos.reduce((n,p) => n + Number(p.total || 0), 0))}</em></>}
          </button>;
        })}</div></section>) : <p className="sd-mensaje">{filtro === 'mias' ? 'No hay mesas con comandas enviadas por vos en esta sesión.' : 'No hay mesas que coincidan con la búsqueda.'}</p>}
      </div>
      <footer className="sd-footer"><button type="button" onClick={onMapa}><LayoutGrid size={14}/> Ver mapa de mesas →</button><button type="button" onClick={onCerrar}>Elegir después</button></footer>
    </section>
  </div>, document.body);
}

function Utensilios() { return <Table2 size={18}/>; }
