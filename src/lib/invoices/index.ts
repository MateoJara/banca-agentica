// Punto de entrada de facturas (H-40, H-41). El chat (P3) y el panel llaman a analyzeInvoice: lee la
// cuenta de cobro, la compara con el historial de Francisco y devuelve los campos, las alertas y un texto
// corto para Francisco. No mueve plata: el pago, si Francisco lo pide, va por el orquestador con su aprobación.
import type { LlmClient } from '@/lib/agent/llm';
import { FRANCISCO_ID } from '@/lib/belo';
import { describeAlert, isWarning, money } from './alerts';
import { extractInvoice, ISSUER_UNKNOWN } from './extract';
import { checkInvoice } from './guards';
import { invoiceHistory } from './history';
import type { InvoiceAlert, InvoiceFields } from './types';

export type { InvoiceAlert, InvoiceFields, PastInvoice } from './types';
export { SAMPLE_INVOICES } from './history';
export { describeAlert, isWarning } from './alerts';

export type InvoiceAnalysis =
  | {
      ok: true;
      fields: InvoiceFields;
      alerts: InvoiceAlert[];
      source: 'rules' | 'ai';
      message: string;
      // true solo si coincide con una factura ya pagada (mismo belotag, sin subida). Con un emisor
      // nuevo es false: el agente no propone pagar sin que Francisco confirme a quién le paga.
      safeToPay: boolean;
      // Es un comprobante de algo que ya se pagó (voucher, recibo, pago exitoso): no hay nada que pagar
      paid: boolean;
    }
  | { ok: false; reason: string };

const named = (f: InvoiceFields) => f.issuer !== ISSUER_UNKNOWN;

function paidMessage(f: InvoiceFields): string {
  const a = named(f) ? ` a ${f.issuer}` : ' (no se ve el nombre del comercio)';
  return `Es un comprobante de un pago que ya se hizo: ${money(f.amount)}${a}. No hay nada que pagar.`;
}

function messageFor(f: InvoiceFields, alerts: InvoiceAlert[]): string {
  const lines = [
    `${named(f) ? `Leí la cuenta de cobro de ${f.issuer}` : 'Leí una cuenta de cobro (no se ve quién cobra)'}: ${money(f.amount)}${f.belotag ? ` a ${f.belotag}` : ''}${f.dueDate ? `, vence ${f.dueDate}` : ''}.`,
  ];
  const warnings = alerts.filter(isWarning);
  if (warnings.length > 0) {
    lines.push(...warnings.map((a) => `⚠️ ${describeAlert(a)}`));
    lines.push('No la pago sin que la revises.');
  } else if (alerts.some((a) => a.kind === 'new_issuer')) {
    lines.push(describeAlert({ kind: 'new_issuer' }));
    lines.push(`Antes de pagar, confirma que ${f.belotag ?? 'el belotag'} sea de quien te cobra.`);
  } else {
    lines.push('El monto y el belotag coinciden con lo que ya pagaste.');
  }
  return lines.join('\n');
}

export async function analyzeInvoice(
  text: string,
  opts: { userId?: string; llm?: LlmClient | null } = {},
): Promise<InvoiceAnalysis> {
  const extracted = await extractInvoice(text, opts.llm ?? null);
  if (!extracted.ok) return extracted;
  // Un comprobante no se compara con el historial ni se paga: solo se cuenta qué fue
  if (extracted.status === 'pagado') {
    return {
      ok: true,
      fields: extracted.fields,
      alerts: [],
      source: extracted.source,
      message: paidMessage(extracted.fields),
      safeToPay: false,
      paid: true,
    };
  }
  const alerts = checkInvoice(extracted.fields, invoiceHistory(opts.userId ?? FRANCISCO_ID), extracted.belotagsFound);
  return {
    ok: true,
    fields: extracted.fields,
    alerts,
    source: extracted.source,
    message: messageFor(extracted.fields, alerts),
    safeToPay: alerts.length === 0,
    paid: false,
  };
}
