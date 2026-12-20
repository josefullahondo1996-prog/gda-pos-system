# Asistente telefónico de PyPos

## Qué incluye

- Atención entrante en español con Twilio ConversationRelay y Gemini.
- Llamadas salientes individuales desde el panel exclusivo para desarrolladores.
- Validación `X-Twilio-Signature` tanto en webhooks como en el handshake WebSocket.
- Confirmación doble antes de iniciar una llamada y confirmación de consentimiento en el formulario.
- Lista persistente de números que pidieron no recibir más llamadas; el backend rechaza esos destinos.
- Máximo de cinco salientes por usuario y por hora, y espera de cinco minutos antes de volver a marcar al mismo número.
- Historial operativo mínimo. No guarda grabaciones ni transcripciones.

La IA solo responde preguntas generales sobre PyPos. No puede ejecutar ventas, pagos, cambios de caja ni acciones de Supabase. Si desconoce un precio o una condición, pide que el equipo lo confirme.

## Cuenta y activación

Todavía hace falta crear/configurar Twilio y solicitar el acceso a ConversationRelay. En la cuenta, habilitá las condiciones de IA de Voice, completá el onboarding seleccionando voz y reconocimiento en español y conectá un número de voz. La disponibilidad de números paraguayos y los permisos del plan dependen de la cuenta Twilio. Seguí el [onboarding oficial de ConversationRelay](https://www.twilio.com/docs/voice/conversationrelay/onboarding).

En Vercel, agregá estas variables **como secretos del entorno Production y Preview**, nunca al repositorio ni al navegador:

| Variable | Uso |
| --- | --- |
| `VOICE_PUBLIC_BASE_URL` | Origen HTTPS público, por ejemplo `https://pypos.vercel.app`, sin barra final |
| `TWILIO_ACCOUNT_SID` | Cuenta Twilio |
| `TWILIO_API_KEY` | API Key restringida para crear llamadas |
| `TWILIO_API_SECRET` | Secreto de esa API Key |
| `TWILIO_AUTH_TOKEN` | Validar firmas entrantes de Twilio |
| `TWILIO_VOICE_NUMBER` | Número saliente/entrante Twilio en formato E.164 |
| `SUPABASE_URL` | URL del proyecto usado por PyPos |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo servidor; no `VITE_` y nunca en código del navegador |
| `GEMINI_API_KEY` | Clave del modelo usada solo por el WebSocket del servidor |
| `VOICE_GEMINI_MODEL` | Opcional; por defecto `gemini-3.8-flash` |
| `VOICE_LANGUAGE` | Opcional; por defecto `es-ES` |
| `VOICE_ALLOWED_COUNTRY_CODES` | Opcional; por defecto `+595`; separar prefijos con comas |
| `VOICE_CALLS_ENABLED` | Mantener `false`; cambiar a `true` solo al terminar la preparación y autorizar una primera prueba |

Usá una API Key Twilio restringida para operaciones de llamadas y mantén el Auth Token únicamente para validar firmas. No copies esas claves a `src/`, `.env` versionados ni a ajustes de empresa.

## Twilio Console

1. Configurá la URL de voz del número o de la TwiML App como `https://TU-DOMINIO/api/voice/incoming`, método POST.
2. Configurá el callback de estado como `https://TU-DOMINIO/api/voice/status`, método POST.
3. Verificá que Fluid Compute esté habilitado en el proyecto de Vercel, requisito para WebSockets. La función `api/voice/ws.js` tiene un máximo de 300 segundos. ConversationRelay puede reconectarse si Vercel cierra la conexión; el contexto previo vive en memoria y podría reiniciarse.
4. Aplicá `database/migration_pypos_asistente_llamadas.sql` en el proyecto Supabase correcto. Las tablas no tienen políticas para `anon` ni `authenticated`; solo las usa el backend con service role. La función SQL también serializa solicitudes para que los límites de llamadas no se salteen con envíos simultáneos.
5. Desplegá Vercel y comprobá primero una llamada entrante de prueba. Las salientes permanecen bloqueadas mientras `VOICE_CALLS_ENABLED` no sea `true`.

## Desarrollo local

`npm run dev` inicia Vite y sirve la interfaz, pero no ejecuta las funciones de `api/voice`. Para probar el backend localmente necesitás `vercel dev` con las variables de entorno cargadas; si todavía no tenés esas credenciales, usá un deployment Preview cuando conectes Twilio. Las claves privadas nunca van en variables `VITE_`.

## Privacidad y límites

El asistente se identifica como virtual. Se envía al proveedor de IA el texto reconocido de cada turno para generar respuestas. El servidor mantiene el contexto de voz solo durante la conexión activa y no guarda transcript. El historial sí conserva el número, dirección, hora, estado, duración, confirmación de consentimiento y cuenta de desarrollador que inició la llamada.

Las llamadas salientes no son campañas automáticas; se marcan de a una desde el panel. La casilla de PyPos es un control operativo y no sustituye el registro de evidencia de consentimiento ni la revisión de las reglas aplicables al destinatario. La solicitud de no llamar se conserva en `pypos_voice_dnc` y no hay pantalla para quitarla.
