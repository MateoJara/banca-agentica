// Facturas en el chat (issue #20, H-40 y H-41). Aquí solo se reconoce una cuenta de cobro pegada y se
// redacta la respuesta; la lectura y los guardianes son de P4 (lib/invoices) y el pago, si Laura lo
// quiere, va por el flujo de siempre: propuesta → "1" → aprobación en Belo. Con alertas no se propone pago.
import type { InvoiceAnalysis } from '@/lib/invoices';
import { isWarning } from '@/lib/invoices/alerts';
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

  // Con alertas (monto que subió, otro belotag...) solo se avisa: nada se propone sin que ella revise
  if (r.alerts.some(isWarning) || !r.fields.belotag) return r.message;
  if (!deps.proposeTransfer) return r.message;

  const proposal = await deps.proposeTransfer(userId, {
    type: 'send',
    amount: r.fields.amount,
    contact: r.fields.belotag,
  });
  return `${r.message}\n\n${transferText(proposal)}`;
}
