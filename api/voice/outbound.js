import twilio from 'twilio';
import { buildConversationTwiml, getPublicBaseUrl, getVoiceConfiguration, requirePyPosDeveloper, saveCall, sendJson } from '../../server/voice-agent/shared.js';

const normalizePhone = (value) => String(value || '').replace(/[\s().-]/g, '');

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método no permitido.' });
  const access = await requirePyPosDeveloper(req);
  if (access.error) return sendJson(res, access.status, { error: access.error });

  const config = getVoiceConfiguration();
  if (!config.outboundReady) return sendJson(res, 503, { error: 'Las llamadas salientes están desactivadas o falta terminar la configuración del servidor.' });

  const phone = normalizePhone(req.body?.phone);
  const contactName = String(req.body?.contactName || '').trim().slice(0, 100);
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return sendJson(res, 400, { error: 'Ingresá un teléfono internacional válido, por ejemplo +595981234567.' });
  const allowedCodes = (process.env.VOICE_ALLOWED_COUNTRY_CODES || '+595').split(',').map((item) => item.trim()).filter(Boolean);
  if (!allowedCodes.some((code) => phone.startsWith(code))) {
    return sendJson(res, 400, { error: 'El país de destino no está habilitado para llamadas salientes.' });
  }
  if (req.body?.consentConfirmed !== true) return sendJson(res, 400, { error: 'Confirmá que esta persona autorizó recibir la llamada comercial.' });

  const { data: doNotCall, error: dncError } = await access.admin
    .from('pypos_voice_dnc')
    .select('phone_e164')
    .eq('phone_e164', phone)
    .maybeSingle();
  if (dncError) return sendJson(res, 503, { error: 'No se pudo comprobar la lista de no llamar. No se inició ninguna llamada.' });
  if (doNotCall) return sendJson(res, 409, { error: 'Este número pidió no recibir llamadas comerciales.' });

  const { data: claim, error: claimError } = await access.admin.rpc('pypos_voice_claim_outbound_attempt', {
    p_user_id: access.user.id,
    p_phone_e164: phone,
    p_consent_confirmed: true,
  });
  if (claimError) return sendJson(res, 503, { error: 'No se pudo comprobar de forma segura el límite de llamadas. No se inició ninguna llamada.' });
  if (!claim?.allowed) {
    const tooMany = ['hourly_limit', 'recent_duplicate'].includes(claim?.reason);
    return sendJson(res, tooMany ? 429 : 409, {
      error: claim?.reason === 'do_not_call'
        ? 'Este número pidió no recibir llamadas comerciales.'
        : claim?.reason === 'hourly_limit'
          ? 'Límite de seguridad: máximo cinco llamadas salientes por hora.'
          : claim?.reason === 'recent_duplicate'
            ? 'Ya se llamó a ese número recientemente. Esperá cinco minutos antes de volver a intentar.'
            : 'No se autorizó el intento de llamada. Revisá el consentimiento y el número.',
    });
  }

  const baseUrl = getPublicBaseUrl(req);
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const client = twilio(process.env.TWILIO_API_KEY, process.env.TWILIO_API_SECRET, { accountSid });
  const greeting = contactName
    ? `Hola${contactName ? ` ${contactName}` : ''}, soy el asistente virtual de PyPos. Me indicaron que podía llamarte. ¿Tenés un minuto?`
    : 'Hola, soy el asistente virtual de PyPos. Me indicaron que podía llamarte. ¿Tenés un minuto?';

  try {
    const call = await client.calls.create({
      to: phone,
      from: process.env.TWILIO_VOICE_NUMBER,
      twiml: buildConversationTwiml(baseUrl, greeting),
      statusCallback: `${baseUrl}/api/voice/status`,
      statusCallbackMethod: 'POST',
      statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
    });

    await saveCall(access.admin, {
      twilio_call_sid: call.sid,
      direction: 'outbound',
      from_number: process.env.TWILIO_VOICE_NUMBER,
      to_number: phone,
      status: String(call.status || 'queued').toLowerCase(),
      consent_confirmed: true,
      consent_source: 'pypos_developer_confirmation',
      created_by: access.user.id,
    });

    return sendJson(res, 202, { callSid: call.sid, status: call.status, message: 'Llamada iniciada.' });
  } catch (error) {
    console.error('Twilio no pudo iniciar la llamada saliente:', error?.message || 'error desconocido');
    return sendJson(res, 502, { error: 'Twilio no pudo iniciar la llamada. Revisá el número y la configuración de voz.' });
  }
}

