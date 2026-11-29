// Webhook de WhatsApp (H-31). Twilio manda cada mensaje aquí como formulario POST.
// 1) Firma inválida → 403. 2) Número no vinculado → aviso, sin ejecutar nada.
// 3) Francisco → vigía + pipeline + router dentro de withDemoState (issue #11), respuesta en TwiML.
// La firma se valida antes de cargar el estado: no lo necesita.
// 4) Factura en PDF o foto: Twilio espera la respuesta como mucho 15 s y leer el archivo con IA puede
//    tardar más. Se contesta "lo estoy leyendo" y la respuesta sale después por la API REST (after).
import { after } from 'next/server';
import { fetchLimited, isSupportedFile, type Attachment } from '@/lib/agent/invoice-file';
import { FRANCISCO_ID } from '@/lib/belo';
import { twilioConfigFromEnv, WhatsAppSender } from '@/lib/channels/whatsapp-sender';
import { processInbound } from '@/lib/channels/inbound';
import { withDemoState } from '@/lib/db/demo-state';
import { isValidTwilioSignature } from '@/lib/channels/twilio-signature';
import { NO_VINCULADO, parseTwilioMessage, twiml } from '@/lib/channels/whatsapp';
import { linkedPhone } from '@/lib/channels/linked';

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

  const parsed = parseTwilioMessage(params, { linkedPhone: linkedPhone(), userId: FRANCISCO_ID });
  if (!parsed.linked) return xml(twiml(NO_VINCULADO));

  const twilio = twilioConfigFromEnv();
  if (parsed.media && isSupportedFile(parsed.media.mimeType) && twilio) {
    const { url, mimeType } = parsed.media;
    const file: Attachment = {
      mimeType,
      // Solo archivos de Twilio, con las credenciales de la cuenta (Twilio puede pedirlas para los adjuntos)
      load: () => {
        if (!url.startsWith('https://api.twilio.com/')) throw new Error('el adjunto no viene de Twilio');
        const basic = Buffer.from(`${twilio.accountSid}:${twilio.authToken}`).toString('base64');
        return fetchLimited(url, { headers: { Authorization: `Basic ${basic}` } });
      },
    };
    const to = linkedPhone() ?? '';
    after(async () => {
      const sender = new WhatsAppSender(twilio);
      try {
        const { reply } = await withDemoState(() => processInbound(parsed.msg, undefined, file));
        await sender.send(to, reply);
      } catch (err) {
        console.error('[api/whatsapp] factura en archivo', err instanceof Error ? err.message : err);
        await sender.send(to, 'No pude leer tu archivo ahora. Intenta de nuevo en un momento.').catch(() => {});
      }
    });
    return xml(twiml('Recibí tu archivo. Lo estoy leyendo, dame unos segundos…'));
  }

  try {
    const { reply } = await withDemoState(() => processInbound(parsed.msg));
    return xml(twiml(reply));
  } catch (err) {
    console.error('[api/whatsapp]', err);
    return xml(twiml('No pude responder ahora. Intenta de nuevo en un momento.'));
  }
}
