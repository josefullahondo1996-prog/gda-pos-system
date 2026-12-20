-- Registros mínimos para el asistente telefónico comercial de PyPos.
-- No se almacenan audio, transcripciones ni grabaciones.
CREATE TABLE IF NOT EXISTS public.pypos_voice_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  twilio_call_sid text NOT NULL UNIQUE,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  from_number text,
  to_number text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  duration_seconds integer CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  consent_confirmed boolean NOT NULL DEFAULT false,
  consent_source text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);

CREATE INDEX IF NOT EXISTS pypos_voice_calls_created_at_idx
  ON public.pypos_voice_calls (created_at DESC);
CREATE INDEX IF NOT EXISTS pypos_voice_calls_created_by_idx
  ON public.pypos_voice_calls (created_by, created_at DESC);

ALTER TABLE public.pypos_voice_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pypos_voice_calls FROM anon, authenticated;
GRANT ALL ON TABLE public.pypos_voice_calls TO service_role;

-- Respetar en forma permanente las solicitudes de no recibir llamadas salientes.
CREATE TABLE IF NOT EXISTS public.pypos_voice_dnc (
  phone_e164 text PRIMARY KEY,
  source_call_sid text,
  source text NOT NULL DEFAULT 'caller_requested_stop',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pypos_voice_dnc ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pypos_voice_dnc FROM anon, authenticated;
GRANT ALL ON TABLE public.pypos_voice_dnc TO service_role;

-- Registro de intentos para aplicar límites aun cuando lleguen solicitudes simultáneas.
CREATE TABLE IF NOT EXISTS public.pypos_voice_outbound_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pypos_voice_attempts_user_created_idx
  ON public.pypos_voice_outbound_attempts (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS pypos_voice_attempts_phone_created_idx
  ON public.pypos_voice_outbound_attempts (phone_e164, created_at DESC);

ALTER TABLE public.pypos_voice_outbound_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pypos_voice_outbound_attempts FROM anon, authenticated;
GRANT ALL ON TABLE public.pypos_voice_outbound_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.pypos_voice_claim_outbound_attempt(
  p_user_id uuid,
  p_phone_e164 text,
  p_consent_confirmed boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_attempt_id uuid;
  v_now timestamptz := now();
BEGIN
  IF p_user_id IS NULL OR p_consent_confirmed IS DISTINCT FROM true
     OR p_phone_e164 IS NULL OR p_phone_e164 !~ '^\+[1-9][0-9]{7,14}$' THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_request');
  END IF;

  -- Serializa por usuario y teléfono para que varias solicitudes simultáneas no evadan límites.
  PERFORM pg_advisory_xact_lock(hashtextextended('pypos-voice-user:' || p_user_id::text, 0));
  PERFORM pg_advisory_xact_lock(hashtextextended('pypos-voice-phone:' || p_phone_e164, 0));

  IF EXISTS (SELECT 1 FROM public.pypos_voice_dnc WHERE phone_e164 = p_phone_e164) THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'do_not_call');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.pypos_voice_outbound_attempts
    WHERE created_by = p_user_id
      AND created_at >= v_now - interval '1 hour'
    GROUP BY created_by
    HAVING count(*) >= 5
  ) THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'hourly_limit');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.pypos_voice_outbound_attempts
    WHERE phone_e164 = p_phone_e164
      AND created_at >= v_now - interval '5 minutes'
  ) THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'recent_duplicate');
  END IF;

  INSERT INTO public.pypos_voice_outbound_attempts (created_by, phone_e164)
  VALUES (p_user_id, p_phone_e164)
  RETURNING id INTO v_attempt_id;

  DELETE FROM public.pypos_voice_outbound_attempts
  WHERE created_at < v_now - interval '30 days';

  RETURN jsonb_build_object('allowed', true, 'attemptId', v_attempt_id);
END;
$$;

REVOKE ALL ON FUNCTION public.pypos_voice_claim_outbound_attempt(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pypos_voice_claim_outbound_attempt(uuid, text, boolean) TO service_role;

