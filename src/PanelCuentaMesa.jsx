import { useEffect, useState } from 'react';
import { ArrowLeftRight, Ban, ChevronDown, ClipboardList, MapPin, Pencil, Plus, Printer, Split, UserRound, X } from 'lucide-react';
import { supabase } from './supabaseClient';
import SelectorClienteMesa from './SelectorClienteMesa';
import RestaurantePrecuenta from './RestaurantePrecuenta';
import CobrarAparteMesa from './CobrarAparteMesa';
import './panel-cuenta-mesa.css';

const moneda = n => 'Gs. ' + Math.round(Number(n) || 0).toLocaleString('es-PY');
const subtotal = item => Number(item.subtotal ?? Number(item.precio_unitario || 0) * Number(item.cantidad || 0)) || 0;

export default function PanelCuentaMesa({ empresaId, empresaNombre, mesa, cuenta, carrito, totalBorrador, enviando, onEnviar, onCantidad, onQuitar, onDestino, onCobrar, onActualizar, notificar, persona, setPersona, personasPorPedido }) {
  const [cantidadPersonas, setCantidadPersonas] = useState(3);
  const [dialogo, setDialogo] = useState('');
  const [edicion, setEdicion] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [clientes, setClientes] = useState([]);
  const [cliente, setCliente] = useState('Cliente Ocasional');
  const [clienteDetalle, setClienteDetalle] = useState(null);
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [errorClientes, setErrorClientes] = useState('');
  useEffect(() => {
    if (!empresaId) return;
    let vigente = true;
    supabase.from('clientes').select('id,nombre,nombre_empresa,documento_nro,tipo_documento,celular').eq('empresa_id', empresaId).order('nombre')
      .then(({ data, error }) => { if (vigente) { setClientes(data || []); setErrorClientes(error ? 'No se pudieron cargar los clientes.' : ''); } });
    return () => { vigente = false; };
  }, [empresaId]);
  const pedidos = [...(cuenta?.pedidos || [])].sort((a,b) => new Date(a.creado_en) - new Date(b.creado_en));
  const totalCuenta = cuenta?.total || 0;
  const listos = pedidos.filter(p => p.estado === 'completado');
  const personasUsadas = pedidos.map(p => Number(String(personasPorPedido[String(p.id)] || '').replace('Persona ', '')) || 0);
  const numeroPersonas = Math.max(cantidadPersonas, ...personasUsadas);
  const filtrados = persona === 'Toda la mesa' ? pedidos : pedidos.filter(p => (personasPorPedido[String(p.id)] || 'Toda la mesa') === persona);
  const abrir = tipo => { setMotivo(''); setDialogo(tipo); };
  const editar = (pedido, indice = null) => {
    setEdicion({ pedido, items: (Array.isArray(pedido.items) ? pedido.items : []).map((item, i) => ({ ...item, cantidad: i === indice ? 0 : Number(item.cantidad || 1) })) });
    setMotivo(''); setDialogo('editar');
  };
  const guardar = async e => {
    e.preventDefault();
    if (ocupado || motivo.trim().length < 3) return;
    setOcupado(true);
    try {
      let resultado;
      if (dialogo === 'cancelar') {
        resultado = await supabase.rpc('cancelar_pedidos_qr_mesa', { p_pedido_ids: pedidos.map(p => p.id), p_motivo: motivo.trim() });
      } else {
        const items = edicion.items.filter(i => Number(i.cantidad) > 0).map(i => ({ producto_id: i.producto_id, cantidad: Number(i.cantidad), ...(i.configuracion_pizza && Object.keys(i.configuracion_pizza).length ? { configuracion_pizza: i.configuracion_pizza } : {}) }));
        if (!items.length) { notificar.error('La comanda debe conservar al menos un producto. Para anularla, usá cancelar cuenta.'); return; }
        resultado = await supabase.rpc('corregir_pedido_qr_mesa_variantes', { p_pedido_id: edicion.pedido.id, p_items: items, p_nota: edicion.pedido.nota || null, p_motivo: motivo.trim() });
      }
      if (resultado.error) { notificar.error(resultado.error.message || 'No se pudo guardar el cambio.'); return; }
      setDialogo(''); setEdicion(null); onActualizar?.(); notificar.exito('Cambio registrado.');
    } catch (err) { notificar.error(err.message || 'No se pudo guardar el cambio.'); }
    finally { setOcupado(false); }
  };
  const cobrar = (ids, seleccion = null) => { setDialogo(''); onCobrar(ids, cliente, seleccion); };
  const unidades = pedidos.reduce((n,p) => n + (Array.isArray(p.items) ? p.items.reduce((s,i) => s + Number(i.cantidad || 0), 0) : 0), 0);
  return <aside className="mesa-panel">
    <header className="mesa-panel-head">
      <div className="mesa-panel-title"><button type="button" onClick={onDestino}><MapPin size={14}/> {mesa?.nombre || 'Mesa'} <ChevronDown size={13}/></button>
        {pedidos[0]?.numero_pedido && <b>#{pedidos[0].numero_pedido}</b>}</div>
      <p>{unidades} en cocina · {carrito.reduce((n,i) => n + i.cantidad, 0)} por enviar</p>
      <div className="mesa-cliente-fila"><label className={'mesa-cliente' + (clienteDetalle ? ' mesa-cliente-elegido' : '')}><UserRound size={15}/><span className="mesa-cliente-nombre" title={cliente}>{cliente}{clienteDetalle?.documento_nro && <small>{clienteDetalle.tipo_documento || 'Doc.'}: {clienteDetalle.documento_nro}</small>}</span><select aria-label="Cliente para el cobro" value={cliente} onChange={e => { setCliente(e.target.value); setClienteDetalle(clientes.find(c => (c.nombre_empresa || c.nombre) === e.target.value) || null); }}>
        <option>Cliente Ocasional</option>{clientes.map(c => <option key={c.id} value={c.nombre_empresa || c.nombre}>{c.nombre_empresa || c.nombre}</option>)}
      </select><ChevronDown size={13}/></label><button type="button" className="mesa-cliente-nuevo" onClick={() => setNuevoCliente(true)} aria-label="Añadir cliente"><Plus size={17}/></button></div>
      {errorClientes && <p role="alert">{errorClientes}</p>}
    </header>
    <div className="mesa-panel-scroll">
      <div className="mesa-personas"><span>PARA:</span>{['Toda la mesa', ...Array.from({ length: numeroPersonas }, (_,i) => 'Persona ' + (i+1))].map(p => <button type="button" key={p} aria-pressed={persona === p} onClick={() => setPersona(p)}>{p}</button>)}
        <button type="button" className="mesa-add-persona" onClick={() => { setCantidadPersonas(numeroPersonas + 1); setPersona('Persona ' + (numeroPersonas + 1)); }}><Plus size={12}/> Persona</button></div>
      {pedidos.length > 0 && <><h3>Ya enviados a cocina</h3>
        {!filtrados.length && <p className="mesa-muted">Sin comandas asignadas a esta persona en esta sesión.</p>}
        {filtrados.map(p => <section className="mesa-comanda" key={p.id}>
          <div className="mesa-comanda-num">Comanda #{pedidos.indexOf(p) + 1}</div>
          {(Array.isArray(p.items) ? p.items : []).map((item,i) => <div className="mesa-linea" key={i}>
            <div><strong>{item.nombre}</strong><div className="mesa-tags"><span>{personasPorPedido[String(p.id)] || 'Toda la mesa'}</span><span>{p.estado === 'completado' ? 'Listo' : p.estado === 'en_preparacion' ? 'En preparación' : 'Pendiente'}</span></div></div>
            <div className="mesa-linea-precio"><span>{item.cantidad}×</span><b>{moneda(subtotal(item))}</b><button type="button" title="Corregir comanda" aria-label={'Corregir ' + item.nombre} onClick={() => editar(p,i)}><X size={14}/></button></div>
          </div>)}
        </section>)}</>}
      {carrito.length > 0 && <><h3>Por enviar · {persona}</h3>{carrito.map(item => <div className="mesa-borrador" key={item.linea_id || item.producto_id}>
        <div><strong>{item.nombre}</strong><small>{moneda(item.precio_unitario * item.cantidad)}</small></div><div className="mesa-step">
          <button type="button" onClick={() => onCantidad(item.linea_id || item.producto_id,-1)} aria-label="Quitar uno">−</button><b>{item.cantidad}</b>
          <button type="button" onClick={() => onCantidad(item.linea_id || item.producto_id,1)} aria-label="Agregar uno">+</button>
          <button type="button" onClick={() => onQuitar(item.linea_id || item.producto_id)} aria-label="Quitar producto"><X size={13}/></button>
        </div></div>)}</>}
      {!pedidos.length && !carrito.length && <p className="mesa-muted">Elegí productos del menú para preparar la primera comanda.</p>}
    </div>
    <footer className="mesa-panel-footer">
      <div className="mesa-total-row"><div className="mesa-tools">
        <button type="button" title="Corregir última comanda" disabled={!pedidos.length} onClick={() => editar(pedidos[pedidos.length-1])}><Pencil size={15}/></button>
        <button type="button" title="Elegir otro destino" onClick={onDestino}><ArrowLeftRight size={15}/></button>
        <button type="button" title="Cancelar cuenta" disabled={!pedidos.length} onClick={() => abrir('cancelar')}><Ban size={15}/></button>
      </div><strong>TOTAL <b>{moneda(totalCuenta + totalBorrador)}</b></strong></div>
      <button type="button" className="mesa-enviar" disabled={!carrito.length || enviando} onClick={onEnviar}>{enviando ? 'Enviando…' : 'Enviar a cocina'}</button>
      <div className="mesa-cobros">
        <button type="button" className="mesa-cobrar" disabled={!cuenta?.lista || !!carrito.length} title={!cuenta?.lista ? 'La cuenta debe estar lista para cobrar' : 'Cobrar cuenta'} onClick={() => cobrar(pedidos.map(p => p.id))}><Printer size={14}/> Cobrar</button>
        <button type="button" disabled={!listos.length || !!carrito.length} onClick={() => abrir('aparte')}><Split size={14}/> Cobrar aparte</button>
        <button type="button" disabled={!pedidos.length} onClick={() => abrir('cuenta')}><ClipboardList size={14}/> Ver cuenta</button>
      </div>
    </footer>
    {nuevoCliente && <SelectorClienteMesa empresaId={empresaId} empresaNombre={empresaNombre} mesaNombre={mesa?.nombre} onCerrar={() => setNuevoCliente(false)} onSeleccionar={c => {
      setClientes(actual => [...actual.filter(x => x.id !== c.id), c]); setCliente(c.nombre_empresa || c.nombre); setClienteDetalle(c); setNuevoCliente(false);
    }}/>}
    {dialogo === 'cuenta' && cuenta && <RestaurantePrecuenta cuenta={{ ...cuenta, mesa_nombre: mesa?.nombre }} empresaId={empresaId} empresaNombre={empresaNombre} clienteNombre={cliente} onClose={() => setDialogo('')}/>}
    {dialogo === 'aparte' && <CobrarAparteMesa mesa={mesa} pedidos={pedidos} onCerrar={() => setDialogo('')} onContinuar={detalle => cobrar(detalle.map(d => d.pedido_id), detalle)}/>}
    {dialogo && dialogo !== 'cuenta' && dialogo !== 'aparte' && <div className="mesa-modal-fondo" onMouseDown={e => { if (e.target === e.currentTarget && !ocupado) setDialogo(''); }}>
      <section role="dialog" aria-modal="true" aria-label="Gestión de cuenta" className="mesa-modal">
        <header><strong>{dialogo === 'aparte' ? 'Cobrar aparte' : dialogo === 'cuenta' ? 'Cuenta de ' + mesa?.nombre : dialogo === 'cancelar' ? 'Cancelar cuenta' : 'Corregir comanda'}</strong><button type="button" disabled={ocupado} onClick={() => setDialogo('')} aria-label="Cerrar"><X size={18}/></button></header>
        {(dialogo === 'editar' || dialogo === 'cancelar') && <form onSubmit={guardar}>
          {dialogo === 'cancelar' ? <p>Se cancelarán todas las comandas abiertas de esta mesa.</p> : edicion?.items.map((item,i) => <label className="mesa-edit-line" key={i}>{item.nombre}<input type="number" min="0" step="1" required value={item.cantidad} onChange={e => setEdicion(prev => ({ ...prev, items: prev.items.map((it,j) => j === i ? { ...it, cantidad: Number(e.target.value) } : it) }))}/></label>)}
          <label>Motivo del cambio<textarea required minLength={3} maxLength={500} value={motivo} onChange={e => setMotivo(e.target.value)}/></label>
          <button type="submit" className="mesa-confirmar" disabled={ocupado || motivo.trim().length < 3}>{ocupado ? 'Guardando…' : 'Confirmar cambio'}</button>
        </form>}
      </section>
    </div>}
  </aside>;
}

