// Facturas en el chat (issue #20, H-40 y H-41). Aquí solo se reconoce una cuenta de cobro pegada y se
// redacta la respuesta; la lectura y los guardianes son de P4 (lib/invoices) y el pago, si Laura lo
// quiere, va por el flujo de siempre: propuesta → "sí, adelante" → aprobación en Belo.
// Solo se propone pagar si `safeToPay` (mismo belotag que una factura ya pagada y sin subida): con
// alertas o con un emisor nuevo solo se avisa. Las facturas en archivo (PDF o foto) están en invoice-file.ts.
import type { InvoiceAnalysis } from '@/lib/invoices';
import { formatMoney } from '@/lib/format';
import { transferText, type TransferCommand, type TransferResult } from './transfers';

export type InvoiceDeps = {
  analyzeInvoice(text: string): Promise<InvoiceAnalysis>;
  proposeTransfer?(userId: string, cmd: TransferCommand): Promise<TransferResult>;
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

export async function invoiceReply(userId: string, text: string, deps: InvoiceDeps): Promise<string> {
  const r = await deps.analyzeInvoice(text);
  if (!r.ok) return `${FACTURA_ILEGIBLE} (${r.reason})`;
  return replyForAnalysis(userId, r, deps);
}

/** La respuesta para una factura ya leída (pegada o en archivo). */
export async function replyForAnalysis(
  userId: string,
  r: Extract<InvoiceAnalysis, { ok: true }>,
  deps: Pick<InvoiceDeps, 'proposeTransfer'>,
): Promise<string> {
  const { belotag, amount } = r.fields;
  // Con alertas (subió, otro belotag...) o sin belotag: solo se avisa y nada se propone
  if (!belotag || r.alerts.some((a) => a.kind !== 'new_issuer')) return r.message;
  // Emisor nuevo: P4 pide no proponer el pago hasta que Laura confirme a quién le paga (#20)
  if (!r.safeToPay) return `${r.message}\nSi es correcto, escríbeme: *mándale ${formatMoney(amount)} a ${belotag}*`;
  if (!deps.proposeTransfer) return r.message;

  const proposal = await deps.proposeTransfer(userId, { type: 'send', amount, contact: belotag });
  return `${r.message}\n\n${transferText(proposal)}`;
}
