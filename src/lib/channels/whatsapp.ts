// Adaptador de WhatsApp (Twilio sandbox), H-31. Convierte el formulario de Twilio en un
// InboundMessage y arma la respuesta TwiML. Solo el número vinculado de Francisco da órdenes.
import type { InboundMessage } from '@/contratos';

export const NO_VINCULADO =
  'Este número no está vinculado a ninguna cuenta. No puedo hacer nada desde aquí.';

/** Normaliza "whatsapp:+57 300 111 2233" → "whatsapp:+573001112233" para comparar. */
export function normalizePhone(p: string | undefined | null): string {
  return (p ?? '').replace(/\s+/g, '').toLowerCase();
}

export type ParsedWhatsApp =
  | { linked: true; msg: InboundMessage; media?: { url: string; mimeType: string } }
  | { linked: false };

/**
 * Lee los parámetros que manda Twilio (From, Body, NumMedia, MediaUrl0, MediaContentType0).
 * Si From es el número de Francisco, devuelve el mensaje con `from` = id de usuario.
 */
export function parseTwilioMessage(
  params: Record<string, string>,
  opts: { linkedPhone: string | undefined; userId: string; now?: Date },
): ParsedWhatsApp {
  const from = normalizePhone(params.From);
  if (!opts.linkedPhone || from !== normalizePhone(opts.linkedPhone)) return { linked: false };
  const numMedia = Number(params.NumMedia ?? '0');
  const media = numMedia > 0 && params.MediaUrl0 ? { url: params.MediaUrl0, mimeType: params.MediaContentType0 ?? '' } : undefined;
  return {
    linked: true,
    ...(media ? { media } : {}),
    msg: {
      channel: 'whatsapp',
      from: opts.userId,
      text: params.Body?.trim() || undefined,
      mediaUrl: numMedia > 0 ? params.MediaUrl0 : undefined,
      at: (opts.now ?? new Date()).toISOString(),
    },
  };
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Respuesta TwiML con un mensaje, o vacía si no hay texto (la respuesta saldrá luego por la API REST). */
export function twiml(text?: string): string {
  const body = text ? `<Message>${escapeXml(text)}</Message>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;
}
