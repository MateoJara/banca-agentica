// H-11 Redondeo en lote: cada gasto del día se redondea al múltiplo de la regla y la diferencia
// se junta en una sola propuesta diaria a la hora del lote. Función pura.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Money, Rule } from '@/contratos';
import { bogotaDay } from './bogota';
import type { ProposalDraft } from './idle-balance';
import { formatCop, isMoneyText, toAmountText, toDecimal } from './money';

export type Expense = { id: string; amount: Money; at: string };

export type RoundUpInput = {
  userId: string;
  rule: Rule;
  expenses: readonly Expense[]; // gastos detectados por el vigía (pueden venir de varios días)
  balance: Money; // saldo actual en COLt, para el saldo final
  now: string; // hora del reloj simulado
  existingIdemKeys: ReadonlySet<string>;
};

const RoundUpParams = z.object({
  multiple: z
    .string()
    .refine(isMoneyText, 'múltiplo con máximo dos decimales, sin puntos de miles')
    .refine((m) => new Decimal(m).gt(0), 'el múltiplo debe ser mayor que cero'),
  batchAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora del lote como HH:MM'),
  envelopeId: z.string().optional(),
});

// Cuánto falta para llegar al siguiente múltiplo. Un gasto exacto suma 0.
export function roundUpOf(amount: Decimal, multiple: Decimal): Decimal {
  const rest = amount.mod(multiple);
  return rest.isZero() ? new Decimal(0) : multiple.minus(rest);
}

// "HH:MM" en Bogotá
function bogotaTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

export function roundUpIdemKey(userId: string, now: string): string {
  return `${userId}:round_up:${bogotaDay(now)}`;
}

export function evaluateRoundUpBatch(input: RoundUpInput): ProposalDraft | null {
  const { userId, rule, expenses, balance, now, existingIdemKeys } = input;
  if (rule.type !== 'round_up' || !rule.active) return null;
  if (balance.currency !== 'COLt') return null;

  const params = RoundUpParams.parse(rule.params);
  if (Number.isNaN(Date.parse(now))) throw new Error(`Fecha inválida: now="${now}"`);
  // El lote sale una vez al día, desde la hora fijada
  if (bogotaTime(now) < params.batchAt) return null;

  const idemKey = roundUpIdemKey(userId, now);
  if (existingIdemKeys.has(idemKey)) return null;

  const multiple = toDecimal(params.multiple);
  const today = bogotaDay(now);
  const parts = expenses
    .filter((e) => e.amount.currency === 'COLt' && bogotaDay(e.at) === today)
    .map((e) => ({ id: e.id, round: roundUpOf(toDecimal(e.amount.amount), multiple) }))
    .filter((p) => p.round.gt(0));
  if (parts.length === 0) return null;

  const total = parts.reduce((sum, p) => sum.plus(p.round), new Decimal(0));
  const current = toDecimal(balance.amount);
  // No se aparta lo que no hay
  if (total.gt(current)) return null;

  return {
    userId,
    ruleType: 'round_up',
    // D12: el redondeo se queda en COLt como sobre virtual. No pasa por Belo ni mueve plata.
    action: 'envelope_only',
    amount: { amount: toAmountText(total), currency: 'COLt' },
    ...(params.envelopeId ? { to: { envelopeId: params.envelopeId } } : {}),
    inputs: {
      multiple: multiple.toFixed(),
      expenses: String(parts.length),
      expenseIds: parts.map((p) => p.id).join(','),
      day: today,
    },
    calculation:
      `${parts.map((p) => `$${formatCop(p.round)}`).join(' + ')} = $${formatCop(total)}` +
      ` (redondeo a $${formatCop(multiple)} de ${parts.length} ${parts.length === 1 ? 'gasto' : 'gastos'})`,
    // La plata sigue en tus pesos: el sobre es solo una etiqueta sobre el saldo
    balanceAfter: { amount: toAmountText(current), currency: 'COLt' },
    idemKey,
  };
}
