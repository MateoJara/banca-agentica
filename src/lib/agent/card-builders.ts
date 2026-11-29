// Arma las tarjetas del chat a partir de lo que ya calculó el motor y redactó el explicador.
// No calcula montos: solo copia lo que viene en la propuesta.
import type { Money, Operation, Proposal } from '@/contratos';
import type { GoalProgress } from '@/lib/engine/goals';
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

export function proposalCard(p: Proposal, rates?: YieldRates): ChatCard {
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
        : 'Pesos digitales (COLt)';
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
    ...(goal ? { goal: { name: goal.name, saved: goal.saved, target: goal.target, percent: goal.percent } } : {}),
  };
}
