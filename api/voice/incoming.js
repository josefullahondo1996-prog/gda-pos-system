import { buildConversationTwiml, getPublicBaseUrl, getRequestUrl, isValidTwilioRequest, saveCall, getSupabaseAdmin } from '../../server/voice-agent/shared.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end('Method not allowed');

  const requestUrl = getRequestUrl(req);
  if (!isValidTwilioRequest(req, requestUrl)) return res.status(403).end('Forbidden');

  const baseUrl = getPublicBaseUrl(req);
  const number = process.env.TWILIO_VOICE_NUMBER;
  if (!baseUrl || !number) return res.status(503).end('Voice service is not configured');

  const incomingNumber = String(req.body?.To || '');
  if (incomingNumber && incomingNumber !== number) return res.status(403).end('Unknown destination');

  if (req.body?.CallSid) {
    await saveCall(getSupabaseAdmin(), {
      twilio_call_sid: String(req.body.CallSid),
      direction: 'inbound',
      from_number: String(req.body.From || ''),
      to_number: incomingNumber,
      status: String(req.body.CallStatus || 'ringing').toLowerCase(),
    });
  }

  const xml = buildConversationTwiml(
    baseUrl,
    'Hola, soy el asistente virtual de PyPos. ¿En qué puedo ayudarte?'
  );
  res.status(200).setHeader('Content-Type', 'text/xml; charset=utf-8');
  res.end(xml);
}

