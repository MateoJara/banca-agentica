// Facturas en el chat (issue #20, H-40 y H-41): pegadas como texto o enviadas como foto. Aquí solo se
// redacta la respuesta; la lectura y los guardianes son de lib/invoices y el pago, si Laura lo quiere,
// va por el flujo de siempre: propuesta → "sí, adelante" → aprobación en Belo con código. Con alertas,
// o sin un belotag claro, no se propone pago: solo se avisa.
import type { InvoiceAnalysis } from '@/lib/invoices';
import { isWarning } from '@/lib/invoices/alerts';
import type { Photo, PhotoAnalysis } from '@/lib/invoices/photo';
import { invoiceCard } from './card-builders';
import type { ChatCard } from './cards';
import { transferText, type TransferCommand, type TransferResult } from './transfers';

export type InvoiceDeps = {
  analyzeInvoice(text: string): Promise<InvoiceAnalysis>;
  proposeTransfer?(userId: string, cmd: TransferCommand): Promise<TransferResult>;
  /** Lee una foto de factura (transcribe con IA y analiza). Sin esto, las fotos no se pueden leer. */
  readPhoto?(photo: Photo): Promise<PhotoAnalysis>;
  /** Deja la tarjeta de la factura para el chat web (WhatsApp recibe solo el texto). */
  card?(card: ChatCard): void;
};

const SIN_TILDES = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Un mensaje de 3 o más líneas con "total", "valor" o "a pagar" y un monto parece una cuenta de cobro. */
export function looksLikeInvoice(text: string | undefined): boolean {
  if (!text) return false;
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  if (lines.length < 3) return false;
  const t = SIN_TILDES(text);
  return /\b(total|valor|a pagar)\b/.test(t) && /\$\s*\d|\d{1,3}(?:\.\d{3})+/.test(t);
}

export const FACTURA_ILEGIBLE =
  'Parece una cuenta de cobro, pero no pude leerla bien. Pégamela completa, con el total y a quién se paga.';

// Respuestas cuando la foto no se pudo leer. Cada una dice qué hacer, y siempre queda pegar el texto.
export const FOTO = {
  no_llm: 'Para leer fotos necesito la IA y ahora no está activa. Puedes pegar aquí el texto de la factura y la reviso igual.',
  not_invoice:
    'En la foto no veo una cuenta de cobro. Toma la foto de la factura completa, donde se vea el total y a quién se paga.',
  unreadable:
    'No alcanzo a leer el total en la foto. Tómala de frente, con buena luz y sin reflejos, o pega aquí el texto de la factura.',
  failed: 'No pude leer la foto ahora. Intenta de nuevo en un momento o pega aquí el texto de la factura.',
  cannot_parse:
    'Leí la foto, pero no encontré con claridad el total o a quién se paga. Tómala otra vez, más de cerca, o pega aquí el texto.',
} as const;

// Al leer de una foto la IA pudo confundir un número: se le pide a Laura que lo compare antes de aprobar
export const REVISA_FOTO = 'Revisa que el monto y el belotag coincidan con tu foto antes de aprobar.';

/** Respuesta para una factura ya analizada (texto o foto): avisa, o propone el pago si todo coincide. */
async function replyForAnalysis(
  userId: string,
  r: Extract<InvoiceAnalysis, { ok: true }>,
  source: 'photo' | 'text',
  deps: InvoiceDeps,
): Promise<string> {
  const head = source === 'photo' ? `📷 ${r.message}` : r.message;
  // Un comprobante de algo ya pagado, con alertas (monto que subió, otro belotag...) o sin belotag claro:
  // solo se cuenta o se avisa; nada se propone
  if (r.paid || r.alerts.some(isWarning) || !r.fields.belotag || !deps.proposeTransfer) {
    deps.card?.(invoiceCard(r, source));
    return head;
  }
  const result = await deps.proposeTransfer(userId, { type: 'send', amount: r.fields.amount, contact: r.fields.belotag });
  deps.card?.(invoiceCard(r, source, result.kind === 'proposed' ? result.proposal : undefined));
  const tail = source === 'photo' && result.kind === 'proposed' ? `\n${REVISA_FOTO}` : '';
  return `${head}\n\n${transferText(result)}${tail}`;
}

export async function invoiceReply(userId: string, text: string, deps: InvoiceDeps): Promise<string> {
  const r = await deps.analyzeInvoice(text);
  if (!r.ok) return `${FACTURA_ILEGIBLE} (${r.reason})`;
  return replyForAnalysis(userId, r, 'text', deps);
}

/** Foto de una factura (chat web): la lee la IA y sigue el mismo camino que una factura pegada. */
export async function invoicePhotoReply(userId: string, photo: Photo, deps: InvoiceDeps): Promise<string> {
  if (!deps.readPhoto) return FOTO.no_llm;
  const p = await deps.readPhoto(photo);
  if (!p.ok) return FOTO[p.reason];
  if (!p.analysis.ok) return FOTO.cannot_parse;
  return replyForAnalysis(userId, p.analysis, 'photo', deps);
}
