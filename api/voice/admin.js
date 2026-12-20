import { getVoiceConfiguration, requirePyPosDeveloper, sendJson } from '../../server/voice-agent/shared.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Método no permitido.' });
  const access = await requirePyPosDeveloper(req);
  if (access.error) return sendJson(res, access.status, { error: access.error });

  const { data, error } = await access.admin
    .from('pypos_voice_calls')
    .select('id,twilio_call_sid,direction,from_number,to_number,status,duration_seconds,consent_confirmed,created_at,ended_at')
    .order('created_at', { ascending: false })
    .limit(50);
  const { error: limiterError } = await access.admin
    .from('pypos_voice_outbound_attempts')
    .select('id')
    .limit(1);
  const configuration = { ...getVoiceConfiguration(), callHistoryTable: !error, outboundLimiter: !limiterError };
  configuration.outboundReady = configuration.outboundReady && !error && !limiterError;
  return sendJson(res, 200, {
    configuration,
    calls: error ? [] : (data || []),
    warning: error || limiterError ? 'Aplicá la migración SQL del historial y límite seguro antes de habilitar las llamadas salientes.' : '',
  });
}

