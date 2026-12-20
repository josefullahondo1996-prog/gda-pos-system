import { getRequestUrl, isValidTwilioRequest, getSupabaseAdmin, saveCall } from '../../server/voice-agent/shared.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end('Method not allowed');
  if (!isValidTwilioRequest(req, getRequestUrl(req))) return res.status(403).end('Forbidden');

  const sid = String(req.body?.CallSid || '');
  if (sid) {
    const callUpdate = {
      twilio_call_sid: sid,
      direction: String(req.body?.Direction || '').toLowerCase().includes('outbound') ? 'outbound' : 'inbound',
      from_number: String(req.body?.From || ''),
      to_number: String(req.body?.To || ''),
      status: String(req.body?.CallStatus || 'unknown').toLowerCase(),
    };
    if (req.body?.CallDuration !== undefined && Number.isFinite(Number(req.body.CallDuration))) callUpdate.duration_seconds = Number(req.body.CallDuration);
    if (['completed', 'busy', 'failed', 'no-answer', 'canceled'].includes(String(req.body?.CallStatus || '').toLowerCase())) callUpdate.ended_at = new Date().toISOString();
    await saveCall(getSupabaseAdmin(), callUpdate);
  }

  res.status(204).end();
}

