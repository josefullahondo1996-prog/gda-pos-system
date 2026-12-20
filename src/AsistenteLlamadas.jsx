import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, PhoneCall, PhoneIncoming, PhoneOutgoing, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from './supabaseClient';

const estadoLabel = (estado) => ({
  queued: 'En cola', initiated: 'Iniciando', ringing: 'Sonando', 'in-progress': 'En curso', completed: 'Finalizada',
  busy: 'Ocupado', failed: 'Fallida', 'no-answer': 'Sin respuesta', canceled: 'Cancelada',
}[estado] || estado || 'Pendiente');

const fechaLabel = (valor) => valor ? new Date(valor).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' }) : '—';

export default function AsistenteLlamadas() {
  const [estado, setEstado] = useState({ cargando: true, error: '', configuration: null, calls: [] });
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [llamando, setLlamando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [errorLlamada, setErrorLlamada] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    setEstado((actual) => ({ ...actual, cargando: true, error: '' }));
    try {
      const { data: auth } = await supabase.auth.getSession();
      const token = auth?.session?.access_token;
      if (!token) throw new Error('Tu sesión venció. Volvé a iniciar sesión.');
      const response = await fetch('/api/voice/admin', { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No se pudo abrir el panel de llamadas.');
      setEstado({ cargando: false, error: '', configuration: data.configuration, calls: data.calls || [] });
      setAviso(data.warning || '');
    } catch (error) {
      setEstado((actual) => ({ ...actual, cargando: false, error: error.message || 'Error de conexión.' }));
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const config = estado.configuration;
  const pasos = useMemo(() => [
    ['Número de voz Twilio', config?.voiceNumber],
    ['Firma de webhooks', config?.webhookSigningSecret],
    ['URL pública HTTPS', config?.publicUrl],
    ['Clave de IA en el servidor', config?.llmKey],
    ['Credenciales para llamadas salientes', config?.twilioAccount && config?.twilioApiKey],
    ['Acceso seguro a Supabase', Boolean(config?.supabaseAdmin)],
    ['Tabla privada de llamadas', Boolean(config?.callHistoryTable)],
    ['Límite atómico de llamadas', Boolean(config?.outboundLimiter)],
  ], [config]);

  const iniciarLlamada = async (event) => {
    event.preventDefault();
    setMensaje('');
    setErrorLlamada('');
    if (!consentConfirmed) return setErrorLlamada('Confirmá que la persona autorizó recibir una llamada comercial.');
    const destino = phone.trim();
    if (!window.confirm(`¿Iniciar ahora una llamada de PyPos al ${destino}? Confirmá que la persona dio permiso para recibirla.`)) return;

    setLlamando(true);
    try {
      const { data: auth } = await supabase.auth.getSession();
      const response = await fetch('/api/voice/outbound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth?.session?.access_token || ''}` },
        body: JSON.stringify({ phone: destino, contactName, consentConfirmed }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No se pudo iniciar la llamada.');
      setMensaje(`Llamada iniciada. Estado: ${estadoLabel(data.status)}.`);
      setPhone('');
      setContactName('');
      setConsentConfirmed(false);
      await cargar();
    } catch (error) {
      setErrorLlamada(error.message || 'No se pudo iniciar la llamada.');
    } finally {
      setLlamando(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-orange-600">Herramientas PyPos</p>
          <h1 className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">Asistente de llamadas</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">Atiende consultas entrantes y permite devolver llamadas a contactos que autorizaron recibirlas.</p>
        </div>
        <button type="button" onClick={cargar} disabled={estado.cargando} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw size={16} className={estado.cargando ? 'animate-spin' : ''} /> Actualizar
        </button>
      </header>

      {estado.error && <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" />{estado.error}</div>}
      {aviso && <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle size={18} className="mt-0.5 shrink-0" />{aviso}</div>}
      {mensaje && <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"><CheckCircle2 size={18} />{mensaje}</div>}

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="rounded-lg bg-blue-50 p-2.5 text-blue-700"><PhoneIncoming size={21} /></span>
            <div>
              <h2 className="font-bold text-slate-900">Llamadas entrantes</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">El asistente se presenta como virtual, responde sobre PyPos y puede orientar a la persona para solicitar una demostración.</p>
            </div>
          </div>
          <div className={`mt-5 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${config?.inboundReady ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
            {config?.inboundReady ? <CheckCircle2 size={17} /> : <Clock3 size={17} />}
            {config?.inboundReady ? 'Credenciales preparadas; falta confirmar el alta de voz en Twilio' : 'Pendiente de conectar Twilio y configurar el servidor'}
          </div>
        </article>

        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="rounded-lg bg-orange-50 p-2.5 text-orange-700"><PhoneOutgoing size={21} /></span>
            <div>
              <h2 className="font-bold text-slate-900">Llamada saliente manual</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">Cada llamada requiere confirmar el permiso del contacto y confirmar el número antes de marcar. Se aplican límites de seguridad y una lista de no llamar.</p>
            </div>
          </div>
          <form onSubmit={iniciarLlamada} className="mt-5 space-y-3">
            <label className="block text-sm font-semibold text-slate-700">Teléfono internacional
              <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" placeholder="+595981234567" required className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
            <label className="block text-sm font-semibold text-slate-700">Nombre del contacto <span className="font-normal text-slate-500">(opcional)</span>
              <input value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={100} type="text" placeholder="Nombre" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-5 text-slate-700">
              <input checked={consentConfirmed} onChange={(e) => setConsentConfirmed(e.target.checked)} type="checkbox" className="mt-1 accent-orange-600" />
              <span>Confirmo que esta persona autorizó recibir una llamada comercial de PyPos.</span>
            </label>
            {errorLlamada && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{errorLlamada}</p>}
            <button type="submit" disabled={llamando || !config?.outboundReady || !consentConfirmed} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-300">
              <PhoneCall size={17} />{llamando ? 'Iniciando llamada…' : 'Llamar ahora'}
            </button>
            {!config?.outboundReady && <p className="text-xs text-slate-500">Las llamadas salientes permanecen desactivadas hasta conectar la cuenta y habilitarlas en las variables del servidor.</p>}
          </form>
        </article>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-bold text-slate-900">Configuración del servidor</h2>
            <p className="mt-1 text-xs text-slate-500">Solo muestra si cada valor existe; nunca expone secretos.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"><ShieldCheck size={14} /> Acceso de desarrollador</span>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {pasos.map(([label, complete]) => <div key={label} className="flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2.5 text-sm">
            {complete ? <CheckCircle2 size={16} className="text-emerald-600" /> : <Clock3 size={16} className="text-amber-600" />}
            <span className="text-slate-700">{label}</span>
            <span className="ml-auto text-xs font-semibold text-slate-500">{complete ? 'Listo' : 'Pendiente'}</span>
          </div>)}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4"><h2 className="font-bold text-slate-900">Historial de llamadas</h2><p className="mt-1 text-xs text-slate-500">Se guarda metadato operativo; no se graban ni guardan transcripciones.</p></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600"><tr><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Dirección</th><th className="px-4 py-3">Teléfono</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Duración</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {estado.calls.map((call) => <tr key={call.id} className="text-slate-700"><td className="px-4 py-3">{fechaLabel(call.created_at)}</td><td className="px-4 py-3">{call.direction === 'outbound' ? 'Saliente' : 'Entrante'}</td><td className="px-4 py-3">{call.direction === 'outbound' ? call.to_number : call.from_number || call.to_number}</td><td className="px-4 py-3">{estadoLabel(call.status)}</td><td className="px-4 py-3">{call.duration_seconds ? `${Math.floor(call.duration_seconds / 60)}:${String(call.duration_seconds % 60).padStart(2, '0')}` : '—'}</td></tr>)}
              {!estado.cargando && !estado.calls.length && <tr><td colSpan="5" className="px-4 py-10 text-center text-slate-500">Todavía no hay llamadas registradas.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs leading-5 text-slate-500">Las llamadas reales pueden generar cargos de telefonía y de IA. Este panel no graba audio. Antes de activarlo, completá el alta de ConversationRelay y revisá el consentimiento, los horarios y las reglas de contacto aplicables.</p>
    </main>
  );
}
