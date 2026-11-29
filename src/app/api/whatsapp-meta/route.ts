// Webhook de la WhatsApp Cloud API de Meta (alternativa a Twilio, WHATSAPP_PROVIDER=meta).
// GET: verificación del panel de Meta (hub.challenge).
// POST: firma X-Hub-Signature-256 inválida → 403. Válida → 200 de inmediato, y el mensaje se procesa
// después (after) con el mismo flujo que el chat web: vigía + pipeline + router, dentro de withDemoState.
// La respuesta sale por la Graph API. Solo el número vinculado de Francisco da órdenes.
// Un documento o una foto (factura) se descarga de Meta y se lee con IA (lib/agent/invoice-file).
import { after } from 'next/server';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { isSupportedFile, type Attachment } from '@/lib/agent/invoice-file';
import {
  downloadMetaMedia,
  isValidMetaSignature,
  metaConfigFromEnv,
  parseCloudWebhook,
  verifyWebhook,
  WhatsAppCloudSender,
} from '@/lib/channels/whatsapp-cloud';
import { withDemoState } from '@/lib/db/demo-state';
import { linkedPhone } from '@/lib/channels/linked';

// Meta reintenta si no respondemos 200: no procesar dos veces el mismo mensaje (por instancia)
const globalForMeta = globalThis as unknown as { metaSeen?: Set<string> };
const seen = (globalForMeta.metaSeen ??= new Set<string>());

const LEYENDO = 'Recibí tu archivo. Lo estoy leyendo, dame unos segundos…';

export async function GET(req: Request) {
  const challenge = verifyWebhook(new URL(req.url).searchParams, process.env.META_WEBHOOK_VERIFY_TOKEN);
  return challenge === null ? new Response('Forbidden', { status: 403 }) : new Response(challenge, { status: 200 });
}

export async function POST(req: Request) {
  const config = metaConfigFromEnv();
  if (!config) return new Response('WhatsApp Cloud API no configurada', { status: 503 });

  const raw = await req.text(); // la firma se calcula sobre el cuerpo crudo
  if (!isValidMetaSignature(config.appSecret, raw, req.headers.get('x-hub-signature-256'))) {
    return new Response('Firma inválida', { status: 403 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response('ok', { status: 200 }); // nada que procesar; 200 para que no reintente
  }

  const { linked, unlinked } = parseCloudWebhook(payload, { linkedPhone: linkedPhone(), userId: FRANCISCO_ID });
  if (unlinked.length) console.warn('[api/whatsapp-meta] mensajes de números no vinculados ignorados:', unlinked.length);

  const nuevos = linked.filter(({ id }) => !seen.has(id));
  for (const { id } of nuevos) seen.add(id);

  if (nuevos.length) {
    const sender = new WhatsAppCloudSender(config);
    const to = linkedPhone() ?? '';
    after(async () => {
      for (const { msg, media } of nuevos) {
        try {
          // Factura en PDF o foto: se avisa que se está leyendo (la IA tarda unos segundos)
          const file: Attachment | undefined = media
            ? { mimeType: media.mimeType, filename: media.filename, load: () => downloadMetaMedia(config, media.mediaId) }
            : undefined;
          if (file && isSupportedFile(file.mimeType)) await sender.send(to, LEYENDO).catch(() => {});
          const { reply } = await withDemoState(() => processInbound(msg, undefined, file));
          await sender.send(to, reply);
        } catch (err) {
          console.error('[api/whatsapp-meta]', err instanceof Error ? err.message : err);
          await sender.send(to, 'No pude responder ahora. Intenta de nuevo en un momento.').catch(() => {});
        }
      }
    });
  }
  return new Response('ok', { status: 200 });
}
