import { VoiceResponse, getRequestUrl, isValidTwilioRequest } from '../../server/voice-agent/shared.js';

export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end('Method not allowed');
  if (!isValidTwilioRequest(req, getRequestUrl(req))) return res.status(403).end('Forbidden');

  const response = new VoiceResponse();
  response.hangup();
  res.status(200).setHeader('Content-Type', 'text/xml; charset=utf-8');
  res.end(response.toString());
}

