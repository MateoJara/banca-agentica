// Arma las tarjetas del chat a partir de lo que ya calculó el motor y redactó el explicador.
// No calcula montos: solo copia lo que viene en la propuesta.
import type { Money, Operation, Proposal } from '@/contratos';
import type { GoalProgress } from '@/lib/engine/goals';
import type { InvoiceAnalysis } from '@/lib/invoices';
import { describeAlert, isWarning } from '@/lib/invoices/alerts';
import type { ChatCard } from './cards';
import { explainProposal, ruleName, type YieldRates } from './explainer';

const TITLES: Partial<Record<Proposal['ruleType'], string>> = {
  idle_balance: 'Ahorro por saldo ocioso',
  round_up: 'Redondeo del día',
  payday: 'Ahorro de quincena',
  income_split: 'Reparto de tu pago en dólares',
  fx_alert: 'Alerta del dólar',
  bill_reminder: 'Pago de un recordatorio',
};

export function proposalTitle(p: Pick<Proposal, 'ruleType' | 'action'>): string {
  if (p.ruleType === 'manual_transfer') return p.action === 'transfer_belotag' ? 'Envío por belotag' : 'Pedido tuyo';
  return TITLES[p.ruleType] ?? 'Propuesta';
}

/**
 * Etiqueta del saldo de la tarjeta. El abono a una meta y el cambio que pide Francisco calculan lo libre
 * (sin colchón ni sobres); las demás, el saldo total de esa moneda. Antes todas decían "Saldo restante en
 * cuenta" y la del abono se contradecía con "la plata sigue en tu cuenta".
 */
export function balanceAfterLabel(p: Pick<Proposal, 'ruleType' | 'action' | 'inputs'>): string {
  // Pasar plata entre sobres no trae 'free': su saldo es el de la cuenta
  const free = p.action === 'convert' || (p.action === 'envelope_only' && p.inputs.free !== undefined);
  return p.ruleType === 'manual_transfer' && free
    ? 'Te queda libre'
    : 'Saldo restante en cuenta';
}

export function proposalCard(p: Proposal, rates?: YieldRates, notice: readonly string[] = []): ChatCard {
  // Las líneas del mensaje, sin la pregunta final (esa la hacen los botones)
  const lines = explainProposal(p, rates).short.split('\n').slice(0, -1);
  return {
    kind: 'proposal',
    id: p.id,
    title: proposalTitle(p),
    rule: ruleName(p.ruleType),
    amount: p.amount,
    action: p.action,
    ...(p.to?.currency ? { toCurrency: p.to.currency } : {}),
    ...(p.to?.belotag ? { belotag: p.to.belotag } : {}),
    lines,
    balanceAfter: p.balanceAfter,
    balanceLabel: balanceAfterLabel(p),
    ...(notice.length > 0 ? { notice: [...notice] } : {}),
    expiresAt: p.expiresAt,
    ...(rates ? { rates: { colt: rates.COLt, usdt: rates.USDT } } : {}),
  };
}

export function approvalCard(p: Proposal, op: Pick<Operation, 'beloRef' | 'approvalUrl'>): ChatCard {
  const destination =
    p.action === 'transfer_belotag'
      ? `Envío a ${p.to?.belotag ?? 'tu contacto'}`
      : p.to?.currency === 'USDT'
        ? 'Ahorro en dólares digitales (USDT)'
        : 'Pasar a pesos digitales (COLt)';
  return { kind: 'approval', beloRef: op.beloRef, href: op.approvalUrl, amount: p.amount, destination, expiresAt: p.expiresAt };
}

export function reminderCard(p: Proposal, minutesLeft: number): ChatCard {
  return { kind: 'reminder', amount: p.amount, minutesLeft, expiresAt: p.expiresAt };
}

export function balanceCard(balances: Money[], cushion?: string, goal?: GoalProgress): ChatCard {
  return {
    kind: 'balance',
    balances,
    ...(cushion && Number(cushion) > 0 ? { cushion } : {}),
    ...(goal ? { goal: { name: goal.name, saved: goal.saved, target: goal.target, percent: goal.percent, currency: goal.currency } } : {}),
  };
}

type InvoiceOk = Extract<InvoiceAnalysis, { ok: true }>;

/** Tarjeta de una factura leída, con la propuesta de pago si se pudo armar. Solo copia lo que ya se calculó. */
export function invoiceCard(r: InvoiceOk, source: 'photo' | 'text', proposal?: Proposal): ChatCard {
  const f = r.fields;
  const warnings = r.alerts.filter(isWarning).map(describeAlert);
  const newIssuer = r.alerts.some((a) => a.kind === 'new_issuer');
  return {
    kind: 'invoice',
    source,
    issuer: f.issuer,
    amount: f.amount,
    ...(f.belotag ? { belotag: f.belotag } : {}),
    ...(f.dueDate ? { dueDate: f.dueDate } : {}),
    ...(f.concept ? { concept: f.concept } : {}),
    warnings,
    ...(r.paid ? { paid: true as const } : {}),
    ...(!r.paid && warnings.length === 0 && newIssuer ? { note: describeAlert({ kind: 'new_issuer' }) } : {}),
    ...(proposal ? { proposal: { id: proposal.id, expiresAt: proposal.expiresAt, balanceAfter: proposal.balanceAfter } } : {}),
  };
}
