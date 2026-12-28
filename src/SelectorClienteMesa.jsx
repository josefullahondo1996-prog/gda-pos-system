import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, FileText, PlusCircle, Search, UserPlus, Zap } from 'lucide-react';
import { supabase } from './supabaseClient';
import { useConfiguracionEmpresa } from './utils/useConfiguracionEmpresa';
import './selector-cliente-mesa.css';

const nombreCliente = c => c?.nombre_empresa || c?.nombre || '';
const formularioVacio = () => ({ nombre: '', celular: '', direccion: '', email: '', tipo: 'RUC', documento: '', empresa: false });

export default function SelectorClienteMesa({ empresaId, empresaNombre, mesaNombre, onCerrar, onSeleccionar }) {
  const { ajustes } = useConfiguracionEmpresa(empresaId);
  const [tab, setTab] = useState('buscar');
  const [modo, setModo] = useState('rapido');
  const [consulta, setConsulta] = useState('');
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [form, setForm] = useState(formularioVacio);
  const [guardando, setGuardando] = useState(false);
  const [consultando, setConsultando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [opcionesRuc, setOpcionesRuc] = useState([]);
  const dialogo = useRef(null);
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;

  useEffect(() => {
    const anterior = document.activeElement;
    dialogo.current?.focus();
    return () => anterior?.focus?.();
  }, []);

  useEffect(() => {
    const tecla = e => {
      if (e.key === 'Escape' && !guardando) cerrarRef.current();
      if (e.key === 'Tab' && dialogo.current) {
        const elementos = [...dialogo.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')];
        if (!elementos.length) return;
        if (e.shiftKey && (document.activeElement === elementos[0] || document.activeElement === dialogo.current)) { e.preventDefault(); elementos.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === elementos.at(-1)) { e.preventDefault(); elementos[0].focus(); }
      }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [guardando]);

  useEffect(() => {
    let vigente = true;
    setResultados([]);
    setBuscando(false);
    setMensaje('');
    const q = consulta.trim().replace(/[^\p{L}\p{N}\s+\-]/gu, ' ').trim();
    if (tab !== 'buscar' || q.length < 2 || !empresaId) return () => { vigente = false; };
    setBuscando(true);
    const timer = setTimeout(async () => {
      try {
        const patron = `%${q}%`;
        const filtro = ['nombre', 'nombre_empresa', 'documento_nro', 'celular'].map(c => `${c}.ilike.${patron}`).join(',');
        const { data, error } = await supabase.from('clientes').select('id,nombre,nombre_empresa,documento_nro,tipo_documento,celular').eq('empresa_id', empresaId).or(filtro).limit(30);
        if (!vigente) return;
        if (error) throw error;
        setResultados(data || []);
      } catch { if (vigente) setMensaje('No se pudieron buscar los clientes. Intentá de nuevo.'); }
      finally { if (vigente) setBuscando(false); }
    }, 250);
    return () => { vigente = false; clearTimeout(timer); };
  }, [consulta, tab, empresaId]);

  const cambiar = (campo, valor) => setForm(f => ({ ...f, [campo]: valor }));
  const cambiarTab = valor => { setTab(valor); setMensaje(''); setOpcionesRuc([]); };
  const cambiarModo = valor => { setModo(valor); setMensaje(''); setOpcionesRuc([]); };
  const elegirRuc = item => {
    setForm(f => ({ ...f, documento: item.fullRuc || `${item.ruc}-${item.dv}`, nombre: item.name || '', empresa: /\b(S\.?A\.?|S\.?R\.?L\.?|E\.?A\.?S\.?|LTDA|LIMITADA|COOPERATIVA)\b/i.test(item.name || '') }));
    setOpcionesRuc([]);
    setMensaje('Datos encontrados. Revisá el nombre y el tipo de persona antes de guardar.');
  };

  const consultarRuc = async () => {
    const doc = form.documento.trim();
    if (!doc) { setMensaje('Ingresá el RUC para consultar.'); return; }
    setConsultando(true); setMensaje(''); setOpcionesRuc([]);
    try {
      const respuesta = await fetch(`https://ruc.sun.com.py/api/search?q=${encodeURIComponent(doc)}`);
      if (!respuesta.ok) throw new Error('Consulta no disponible');
      const datos = await respuesta.json();
      if (datos.ok === false || !datos.results?.length) { setMensaje('No se encontraron datos. Podés completar el formulario manualmente.'); return; }
      if (datos.results.length === 1) elegirRuc(datos.results[0]);
      else setOpcionesRuc(datos.results);
    } catch { setMensaje('No se pudo consultar el RUC. Podés completar los datos manualmente.'); }
    finally { setConsultando(false); }
  };

  const guardar = async e => {
    e.preventDefault();
    if (guardando) return;
    if (!empresaId) { setMensaje('No se identificó la empresa activa.'); return; }
    const nombre = form.nombre.trim();
    const documento = modo === 'fiscal' ? form.documento.trim() : '';
    if (!nombre || (modo === 'fiscal' && !documento)) { setMensaje('Completá los campos obligatorios.'); return; }
    setGuardando(true); setMensaje('');
    try {
      if (documento) {
        const { data: existente, error } = await supabase.from('clientes').select('id,nombre,nombre_empresa,documento_nro,tipo_documento,celular').eq('empresa_id', empresaId).eq('documento_nro', documento).limit(1);
        if (error) throw error;
        if (existente?.length) {
          setMensaje('Este documento ya está registrado. Seleccioná el cliente existente.');
          setResultados(existente);
          return;
        }
      }
      const limite = Number(ajustes?.default_credit_limit) || 0;
      const { data, error } = await supabase.from('clientes').insert({
        empresa_id: empresaId, tipo_contacto: 'Clientes', codigo_cliente: `CL${Math.floor(1000 + Math.random() * 9000)}`,
        tipo_documento: modo === 'fiscal' ? form.tipo : null, documento_nro: documento || null,
        nombre, nombre_empresa: modo === 'fiscal' && form.empresa ? nombre : null,
        celular: form.celular.trim() || null, email: modo === 'fiscal' ? form.email.trim() || null : null,
        direccion: modo === 'rapido' ? form.direccion.trim() || null : null,
        vendedor_asignado: empresaNombre || null, saldo_apertura: 0, termino_pago: '', limite_credito: limite > 0 ? limite : 0, estado: 'Activo'
      }).select('id,nombre,nombre_empresa,documento_nro,tipo_documento,celular').single();
      if (error) throw error;
      onSeleccionar(data);
    } catch (error) { setMensaje(error.message || 'No se pudo guardar el cliente.'); }
    finally { setGuardando(false); }
  };

  const lista = (items) => <div className="scm-resultados">{items.map(c => <button type="button" key={c.id} onClick={() => onSeleccionar(c)}><strong>{nombreCliente(c)}</strong><small>{[c.documento_nro && `${c.tipo_documento || 'Doc.'}: ${c.documento_nro}`, c.celular].filter(Boolean).join(' · ') || 'Cliente registrado'}</small></button>)}</div>;
  return createPortal(<div className="scm-fondo" onMouseDown={e => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
    <section className="scm-dialogo" role="dialog" aria-modal="true" aria-labelledby="scm-titulo" tabIndex={-1} ref={dialogo}>
      <header><strong id="scm-titulo">Nuevo cliente para {mesaNombre || 'la mesa'}</strong></header>
      <nav className="scm-tabs"><button type="button" aria-pressed={tab === 'buscar'} onClick={() => cambiarTab('buscar')}><Search size={15}/> Buscar en mi lista</button><button type="button" aria-pressed={tab === 'nuevo'} onClick={() => { setResultados([]); cambiarTab('nuevo'); }}><UserPlus size={15}/> Cliente nuevo</button></nav>
      {tab === 'buscar' ? <><div className="scm-cuerpo">
        <input autoFocus aria-label="Buscar cliente" placeholder="Buscá por nombre, RUC, CI o celular..." value={consulta} onChange={e => setConsulta(e.target.value)}/>
        <small>{buscando ? 'Buscando clientes…' : consulta.trim().length < 2 ? 'Escribí al menos 2 letras o números para buscar en tus clientes.' : !resultados.length ? 'No se encontraron clientes.' : 'Seleccioná un cliente de la lista.'}</small>
        {resultados.length > 0 && lista(resultados)}
        {mensaje && <p className="scm-mensaje" role="status">{mensaje}</p>}
        <button type="button" className="scm-rapido-enlace" onClick={() => { setModo('rapido'); cambiarTab('nuevo'); }}><PlusCircle size={15}/> ¿Cliente nuevo? Cargar rápido o con RUC / CI</button>
      </div><footer><button type="button" onClick={onCerrar}>Cancelar</button></footer></> : <form onSubmit={guardar}>
        <div className="scm-cuerpo">
          <div className="scm-modos"><button type="button" aria-pressed={modo === 'rapido'} onClick={() => cambiarModo('rapido')}><Zap size={15}/> Rápido (Nombre + Teléfono)</button><button type="button" aria-pressed={modo === 'fiscal'} onClick={() => cambiarModo('fiscal')}><FileText size={15}/> Con RUC / CI (Factura)</button></div>
          {modo === 'rapido' ? <><p className="scm-info"><Zap size={15}/> Para llevar / Delivery rápido. Si necesitás factura, completá los datos fiscales al cobrar.</p>
            <label>NOMBRE DEL CLIENTE *<input required autoFocus placeholder="Ej: María López" value={form.nombre} onChange={e => cambiar('nombre', e.target.value)}/></label>
            <div className="scm-dos"><label>TELÉFONO / WHATSAPP<input placeholder="Ej: 0981 123 456" value={form.celular} onChange={e => cambiar('celular', e.target.value)}/></label><label>DIRECCIÓN (OPCIONAL)<input placeholder="Barrio / calle / referencia" value={form.direccion} onChange={e => cambiar('direccion', e.target.value)}/></label></div>
          </> : <><div className="scm-documento"><label>TIPO DOC.<select value={form.tipo} onChange={e => { cambiar('tipo', e.target.value); setOpcionesRuc([]); }}><option value="RUC">RUC</option><option value="CÉDULA DE IDENTIDAD">CI</option></select></label><label>NRO. DOCUMENTO *<input required placeholder={form.tipo === 'RUC' ? 'Ej: 4671379-4' : 'Número de cédula'} value={form.documento} onChange={e => { cambiar('documento', e.target.value); setOpcionesRuc([]); }}/></label>{form.tipo === 'RUC' && <button type="button" disabled={consultando} onClick={consultarRuc}><Search size={14}/> {consultando ? '…' : 'RUC'}</button>}</div>
            {opcionesRuc.length > 0 && <div className="scm-resultados">{opcionesRuc.map((r, i) => <button type="button" key={i} onClick={() => elegirRuc(r)}>{r.name} · {r.fullRuc || r.ruc}</button>)}</div>}
            <label>NOMBRE O RAZÓN SOCIAL *<input required placeholder="Ej: Juan Pérez o Empresa S.A." value={form.nombre} onChange={e => cambiar('nombre', e.target.value)}/></label>
            <div className="scm-dos scm-correo"><label>CORREO (PARA ENVIAR KUDE)<input type="email" placeholder="cliente@correo.com (opcional)" value={form.email} onChange={e => cambiar('email', e.target.value)}/></label><label>CELULAR (OPCIONAL)<input placeholder="0981..." value={form.celular} onChange={e => cambiar('celular', e.target.value)}/></label></div>
            <label className="scm-check"><input type="checkbox" checked={form.empresa} onChange={e => cambiar('empresa', e.target.checked)}/> Es empresa (Persona Jurídica)</label>
          </>}
          {mensaje && <div role="status" className="scm-mensaje">{mensaje}{resultados.length > 0 && lista(resultados)}</div>}
        </div><footer><button type="button" disabled={guardando} onClick={onCerrar}>Cancelar</button><button className="scm-guardar" type="submit" disabled={guardando}><Check size={16}/> {guardando ? 'Guardando…' : 'Guardar y usar'}</button></footer>
      </form>}
    </section>
  </div>, document.body);
}
