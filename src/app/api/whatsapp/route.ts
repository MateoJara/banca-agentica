// Webhook de WhatsApp (H-31). Twilio manda cada mensaje aquí como formulario POST.
// 1) Firma inválida → 403. 2) Número no vinculado → aviso, sin ejecutar nada.
// 3) Laura → mismo router que el chat web, respuesta inmediata en TwiML.
import { replyTo } from '@/lib/agent';
import { LAURA_ID } from '@/lib/belo';
import { isValidTwilioSignature } from '@/lib/channels/twilio-signature';
import { NO_VINCULADO, parseTwilioMessage, twiml } from '@/lib/channels/whatsapp';

const xml = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/xml; charset=utf-8' } });

/** URL pública tal como la firmó Twilio (detrás del proxy de Vercel o de un túnel). */
function publicUrl(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get('x-forwarded-proto');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (proto) url.protocol = `${proto.split(',')[0].trim()}:`;
  if (host) url.host = host.split(',')[0].trim();
  return url.toString();
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return new Response('Formulario inválido', { status: 400 });

  const params: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === 'string') params[key] = value;
  });

  const ok = isValidTwilioSignature(
    process.env.TWILIO_AUTH_TOKEN,
    req.headers.get('x-twilio-signature'),
    publicUrl(req),
    params,
  );
  if (!ok) return new Response('Firma inválida', { status: 403 });

  const parsed = parseTwilioMessage(params, { linkedPhone: process.env.LAURA_PHONE, userId: LAURA_ID });
  if (!parsed.linked) return xml(twiml(NO_VINCULADO));

  try {
    return xml(twiml(await replyTo(parsed.msg)));
  } catch (err) {
    console.error('[api/whatsapp]', err);
    return xml(twiml('No pude responder ahora. Intenta de nuevo en un momento.'));
  }
}
