// Webhook de WhatsApp (H-31). Twilio manda cada mensaje aquí como formulario POST.
// 1) Firma inválida → 403. 2) Número no vinculado → aviso, sin ejecutar nada.
// 3) Laura → vigía + pipeline + router dentro de withDemoState (issue #11), respuesta en TwiML.
// La firma se valida antes de cargar el estado: no lo necesita.
import { LAURA_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { withDemoState } from '@/lib/db/demo-state';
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
  if (host) {
    const h = host.split(',')[0].trim();
    url.host = h;
    // Si el host público no trae puerto, no se hereda el interno (":3000" de un túnel): Twilio firmó sin él
    if (!/:\d+$/.test(h)) url.port = '';
  }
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
    const { reply } = await withDemoState(() => processInbound(parsed.msg));
    return xml(twiml(reply));
  } catch (err) {
    console.error('[api/whatsapp]', err);
    return xml(twiml('No pude responder ahora. Intenta de nuevo en un momento.'));
  }
}
