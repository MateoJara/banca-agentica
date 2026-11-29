// Facturas en el chat (issue #20, H-40 y H-41): pegadas como texto, en foto desde el chat web (D22) o en
// archivo (PDF o foto) por WhatsApp, correo y chat web (invoice-file.ts). Aquí se reconoce una cuenta de cobro
// pegada y se redacta la respuesta; la lectura y los guardianes son de P4 (lib/invoices) y el pago, si Francisco lo
// quiere, va por el flujo de siempre: propuesta → "sí, adelante" → aprobación en Belo con código.
// Solo se propone pagar si `safeToPay` (mismo belotag que una factura ya pagada y sin subida): con alertas, con
// un emisor nuevo, sin belotag claro o si es el comprobante de algo ya pagado, solo se avisa.
import type { InvoiceAnalysis } from '@/lib/invoices';
import { formatMoney } from '@/lib/format';
import type { Photo, PhotoAnalysis } from '@/lib/invoices/photo';
import { invoiceCard } from './card-builders';
import { offerText, type ContactOffer } from './contacts';
import type { ChatCard } from './cards';
import { transferText, type TransferCommand, type TransferResult } from './transfers';

export type InvoiceDeps = {
  analyzeInvoice(text: string): Promise<InvoiceAnalysis>;
  proposeTransfer?(userId: string, cmd: TransferCommand): Promise<TransferResult>;
  /** Lee una foto de factura (transcribe con IA y analiza). Sin esto, las fotos no se pueden leer. */
  readPhoto?(photo: Photo): Promise<PhotoAnalysis>;
  /** Deja la tarjeta de la factura para el chat web (WhatsApp recibe solo el texto). */
  card?(card: ChatCard): void;
  /** Si el belotag está en los contactos de Belo (solo a ellos se les puede pagar). */
  isContact?(userId: string, belotag: string): Promise<boolean>;
  /** Deja pendiente "guardar contacto" para pagar esta factura después de guardarlo. */
  offerContact?(userId: string, offer: ContactOffer): void;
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

// Etiquetas que inician una línea en una cuenta de cobro. Van con mayúscula inicial o todo en mayúsculas para
// no partir palabras como "subtotal" o "nuevo valor".
const ETIQUETAS = [
  'NIT', 'Nit',
  'Concepto', 'CONCEPTO',
  'Valor', 'VALOR',
  'Total', 'TOTAL',
  'Pagar a', 'PAGAR A', 'Pagar antes', 'PAGAR ANTES', 'Pagar por', 'PAGAR POR',
  'Nuevo belotag', 'NUEVO BELOTAG', 'Belotag', 'BELOTAG',
  'Vence', 'VENCE', 'Fecha de vencimiento', 'FECHA DE VENCIMIENTO', 'Fecha límite', 'FECHA LÍMITE',
  'Cuenta de cobro', 'CUENTA DE COBRO', 'Factura', 'FACTURA',
];
const ANTES_DE_ETIQUETA = new RegExp(`(?<=\\S)\\s*(?=(?:${ETIQUETAS.map((e) => e.replace(/ /g, '\\s')).join('|')})(?![a-záéíóúñ]))`, 'g');
// Palabra pegada a la anterior ("CerezosCuenta", "7Servicio"): minúscula o dígito seguido de Mayúscula+minúscula
const PALABRA_PEGADA = /(?<=[a-záéíóúñ0-9])(?=[A-ZÁÉÍÓÚÑ][a-záéíóúñ])/g;

/**
 * Una cuenta de cobro que llegó en una sola línea (al pegarla en un campo de una línea se pierden los saltos):
 * dice "cuenta de cobro", "factura", "total a pagar" o "valor:", trae una cifra en pesos y un @belotag.
 * Va a los mismos guardianes que una factura de varias líneas, nunca a la IA libre (que no compara belotags).
 */
export function looksLikeOneLineInvoice(text: string | undefined): boolean {
  if (!text) return false;
  const t = SIN_TILDES(text);
  return (
    /cuenta de cobro|factura|total a pagar|valor\s*:/.test(t) &&
    /\$\s*\d|\d{1,3}(?:\.\d{3})+/.test(t) &&
    /@[a-z0-9][a-z0-9._-]{1,}/.test(t)
  );
}

/** Vuelve a partir en líneas una factura pegada en una sola línea, antes de cada etiqueta conocida. */
export function splitInvoiceLabels(text: string): string {
  return text
    .replace(ANTES_DE_ETIQUETA, '\n')
    .replace(PALABRA_PEGADA, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

/** El texto que va al lector de facturas, o null si el mensaje no parece una cuenta de cobro. */
export function invoiceTextFrom(text: string | undefined): string | null {
  if (looksLikeInvoice(text)) return text ?? null;
  if (looksLikeOneLineInvoice(text)) return splitInvoiceLabels(text!);
  return null;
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

// Al leer de una foto la IA pudo confundir un número: se le pide a Francisco que lo compare antes de aprobar
export const REVISA_FOTO = 'Revisa que el monto y el belotag coincidan con tu foto antes de aprobar.';

/**
 * La respuesta para una factura ya leída: pegada, en foto del chat web o en archivo por WhatsApp o correo.
 * Avisa, o propone el pago solo si es seguro (safeToPay). En el chat web deja además la tarjeta de la factura.
 */
export async function replyForAnalysis(
  userId: string,
  r: Extract<InvoiceAnalysis, { ok: true }>,
  deps: Pick<InvoiceDeps, 'proposeTransfer' | 'card' | 'isContact' | 'offerContact'>,
  source: 'photo' | 'text' = 'text',
): Promise<string> {
  const head = source === 'photo' ? `📷 ${r.message}` : r.message;
  const { belotag, amount } = r.fields;
  // Un comprobante de algo ya pagado, con alertas (subió, otro belotag...) o sin belotag: solo se cuenta o avisa
  if (r.paid || !belotag || r.alerts.some((a) => a.kind !== 'new_issuer') || !deps.proposeTransfer) {
    deps.card?.(invoiceCard(r, source));
    return head;
  }
  // Belo solo paga a contactos: si el belotag no está, se ofrece guardarlo y después se propone el pago
  if (deps.isContact && deps.offerContact && !(await deps.isContact(userId, belotag))) {
    const offer: ContactOffer = { name: r.fields.issuer, belotag, amount };
    deps.offerContact(userId, offer);
    deps.card?.(invoiceCard(r, source));
    return `${head}
${offerText(offer)}`;
  }
  // Emisor nuevo: no se propone el pago hasta que Francisco confirme a quién le paga (#20)
  if (!r.safeToPay) {
    deps.card?.(invoiceCard(r, source));
    return `${head}\nSi es correcto, escríbeme: *mándale ${formatMoney(amount)} a ${belotag}*`;
  }
  const result = await deps.proposeTransfer(userId, { type: 'send', amount, contact: belotag });
  deps.card?.(invoiceCard(r, source, result.kind === 'proposed' ? result.proposal : undefined));
  const tail = source === 'photo' && result.kind === 'proposed' ? `\n${REVISA_FOTO}` : '';
  return `${head}\n\n${transferText(result)}${tail}`;
}

export async function invoiceReply(userId: string, text: string, deps: InvoiceDeps): Promise<string> {
  const r = await deps.analyzeInvoice(text);
  if (!r.ok) return `${FACTURA_ILEGIBLE} (${r.reason})`;
  return replyForAnalysis(userId, r, deps, 'text');
}

/** Foto de una factura (chat web): la lee la IA y sigue el mismo camino que una factura pegada. */
export async function invoicePhotoReply(userId: string, photo: Photo, deps: InvoiceDeps): Promise<string> {
  if (!deps.readPhoto) return FOTO.no_llm;
  const p = await deps.readPhoto(photo);
  if (!p.ok) return FOTO[p.reason];
  if (!p.analysis.ok) return FOTO.cannot_parse;
  return replyForAnalysis(userId, p.analysis, deps, 'photo');
}
