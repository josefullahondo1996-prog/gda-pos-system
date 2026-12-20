import twilio from 'twilio';
import { createClient } from '@supabase/supabase-js';

export const VoiceResponse = twilio.twiml.VoiceResponse;

export function sendJson(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function getPublicBaseUrl(req) {
  const configured = process.env.VOICE_PUBLIC_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return host ? `${String(proto).split(',')[0].trim()}://${String(host).split(',')[0].trim()}` : '';
}

export function getRequestUrl(req, scheme = 'https') {
  const base = getPublicBaseUrl(req);
  if (!base || !req.url) return '';
  return `${base.replace(/^https?:/i, `${scheme}:`)}${req.url}`;
}

export function isValidTwilioRequest(req, url, params = req.body || {}) {
  const secret = process.env.TWILIO_AUTH_TOKEN;
  const signature = req.headers['x-twilio-signature'];
  if (!secret || !signature || !url) return false;
  try {
    return twilio.validateRequest(secret, String(signature), url, params);
  } catch {
    return false;
  }
}

export function buildConversationTwiml(baseUrl, greeting) {
  const response = new VoiceResponse();
  const connect = response.connect({ action: `${baseUrl}/api/voice/fallback` });
  connect.conversationRelay({
    url: `${baseUrl.replace(/^https:/i, 'wss:')}/api/voice/ws`,
    welcomeGreeting: greeting,
    language: process.env.VOICE_LANGUAGE || 'es-ES',
    applicationReconnect: true,
  });
  return response.toString();
}

export function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function requirePyPosDeveloper(req) {
  const header = String(req.headers.authorization || '');
  const token = header.match(/^Bearer\s+(.+)$/i)?.[1];
  const admin = getSupabaseAdmin();
  if (!token || !admin) return { error: 'Sesión no válida o servicio no configurado.', status: 401 };

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData?.user) return { error: 'La sesión venció. Volvé a iniciar sesión.', status: 401 };

  // El propietario/desarrollador puede tener acceso desde developer_admins sin ficha de negocio.
  const { data: developerAdmin, error: developerAdminError } = await admin
    .from('developer_admins')
    .select('auth_user_id')
    .eq('auth_user_id', authData.user.id)
    .eq('activo', true)
    .maybeSingle();
  if (developerAdminError) return { error: 'No se pudo verificar el acceso de desarrollador.', status: 503 };
  if (developerAdmin) return { admin, user: authData.user, profile: null };

  const { data: perfiles, error: profileError } = await admin
    .from('usuarios')
    .select('id, activo, permitir_acceso, roles(nombre)')
    .eq('auth_user_id', authData.user.id)
    .limit(10);

  if (profileError) return { error: 'No se pudo verificar el acceso de desarrollador.', status: 503 };
  const profile = (perfiles || []).find((item) => {
    const roleName = String(item.roles?.nombre || '').toLowerCase();
    return item.activo !== false && item.permitir_acceso !== false
      && (roleName.includes('desarrollador') || roleName.includes('developer'));
  });
  if (!profile) return { error: 'Acceso restringido al equipo de PyPos.', status: 403 };

  return { admin, user: authData.user, profile };
}

export function getVoiceConfiguration() {
  const has = (name) => Boolean(process.env[name]?.trim());
  return {
    inboundReady: has('VOICE_PUBLIC_BASE_URL') && has('TWILIO_AUTH_TOKEN') && has('TWILIO_VOICE_NUMBER') && has('GEMINI_API_KEY'),
    outboundReady: has('VOICE_PUBLIC_BASE_URL') && has('TWILIO_AUTH_TOKEN') && has('TWILIO_ACCOUNT_SID') && has('TWILIO_API_KEY') && has('TWILIO_API_SECRET') && has('TWILIO_VOICE_NUMBER') && has('GEMINI_API_KEY') && process.env.VOICE_CALLS_ENABLED === 'true',
    outboundEnabled: process.env.VOICE_CALLS_ENABLED === 'true',
    twilioAccount: has('TWILIO_ACCOUNT_SID'),
    twilioApiKey: has('TWILIO_API_KEY') && has('TWILIO_API_SECRET'),
    webhookSigningSecret: has('TWILIO_AUTH_TOKEN'),
    voiceNumber: has('TWILIO_VOICE_NUMBER'),
    publicUrl: has('VOICE_PUBLIC_BASE_URL'),
    llmKey: has('GEMINI_API_KEY'),
    supabaseAdmin: Boolean(getSupabaseAdmin()),
    language: process.env.VOICE_LANGUAGE || 'es-ES',
  };
}

export async function saveCall(admin, call) {
  if (!admin) return;
  const payload = { ...call, updated_at: new Date().toISOString() };
  const { error } = await admin
    .from('pypos_voice_calls')
    .upsert(payload, { onConflict: 'twilio_call_sid' });
  if (error) console.error('No se pudo guardar el registro de llamada:', error.message);
}

export async function recordDoNotCall(admin, phone, callSid) {
  if (!admin || !/^\+[1-9]\d{7,14}$/.test(String(phone || ''))) return false;
  const { error } = await admin.from('pypos_voice_dnc').upsert({
    phone_e164: phone,
    source_call_sid: callSid || null,
    source: 'caller_requested_stop',
  }, { onConflict: 'phone_e164', ignoreDuplicates: true });
  if (error) {
    console.error('No se pudo guardar la solicitud de no llamar:', error.message);
    return false;
  }
  return true;
}

