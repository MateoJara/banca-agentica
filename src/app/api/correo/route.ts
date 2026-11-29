// Facturas por correo. El servicio de correo entrante (Postmark) manda aquí cada correo como JSON.
// 1) Sin CORREO_WEBHOOK_SECRET o sin FRANCISCO_EMAIL → 503 (apagado). 2) Clave inválida → 401.
// 3) Correo de otra dirección o sin factura → 200 sin hacer nada (para que el servicio no reintente).
// 4) Correo de Francisco con factura (PDF, foto o en el texto) → 200 de inmediato y, después (after), la IA
//    la lee, pasa por los guardianes de P4 y la respuesta llega a la conversación y al WhatsApp de Francisco.
// El estado es el del Francisco de WhatsApp (fila "francisco"), no el de una sesión del navegador: por eso se
// le pasa el almacén explícito a withDemoState.
import { after } from 'next/server';
import { getNotifier, replyToInvoiceFile, replyToInvoiceText } from '@/lib/agent';
import type { ChatCard } from '@/lib/agent/cards';
import { withReplyCard } from '@/lib/agent/card-slot';
import { FRANCISCO_ID } from '@/lib/belo';
import { emailAddress, isAuthorizedEmailRequest, parseInboundEmail, processEmailInvoice } from '@/lib/channels/email';
import { supabaseStorage, withDemoState } from '@/lib/db/demo-state';
import { linkedEmail } from '@/lib/channels/linked';

// Postmark reintenta si no respondemos 200: no procesar dos veces el mismo correo (por instancia)
const globalForEmail = globalThis as unknown as { emailSeen?: Set<string> };
const seen = (globalForEmail.emailSeen ??= new Set<string>());

// Vercel corta las peticiones de más de 4,5 MB; esto es solo para responder claro antes
const MAX_BODY_BYTES = 6 * 1024 * 1024;

export async function POST(req: Request) {
  const secret = process.env.CORREO_WEBHOOK_SECRET;
  const franciscoEmail = emailAddress(linkedEmail());
  if (!secret || !franciscoEmail) return new Response('Correo entrante no configurado', { status: 503 });
  if (!isAuthorizedEmailRequest(req.headers, secret)) return new Response('No autorizado', { status: 401 });
  if (Number(req.headers.get('content-length') ?? '0') > MAX_BODY_BYTES) {
    return new Response('Correo demasiado grande', { status: 413 });
  }

  const email = parseInboundEmail(await req.json().catch(() => null));
  if (!email) return new Response('ok', { status: 200 });
  if (email.from !== franciscoEmail) {
    console.warn('[api/correo] correo de una dirección no vinculada, ignorado');
    return new Response('ok', { status: 200 });
  }
  if (email.id) {
    if (seen.has(email.id)) return new Response('ok', { status: 200 });
    seen.add(email.id);
  }

  after(async () => {
    try {
      await withDemoState(async () => {
        // Si la respuesta trae propuesta de pago, el chat web la dibuja con su tarjeta
        let card: ChatCard | undefined;
        const withCard = async (fn: () => Promise<string>) => {
          const r = await withReplyCard(fn);
          card = r.card;
          return r.result;
        };
        await processEmailInvoice(FRANCISCO_ID, email, {
          record: (u, from, text) => getNotifier().record(u, from, text),
          replyFile: (u, file) => withCard(() => replyToInvoiceFile(u, file)),
          replyText: (u, text) => withCard(() => replyToInvoiceText(u, text)),
          notify: (u, text) => getNotifier().notify(u, text, card),
        });
      }, supabaseStorage());
    } catch (err) {
      console.error('[api/correo]', err instanceof Error ? err.message : err);
    }
  });
  return new Response('ok', { status: 200 });
}
