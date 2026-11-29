// H-23 Topes diario y mensual. Funciones puras: el orquestador les pasa cuánto se ha movido y
// ellas dicen cuánto queda y recortan la propuesta. El agente nunca puede pasar un tope.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Money, Rule } from '@/contratos';
import { bogotaDay, bogotaMonth } from './bogota';
import type { ProposalDraft } from './idle-balance';
import { floorToPesos, formatCop, isMoneyText, toAmountText, toDecimal } from './money';

// Valores por defecto del documento maestro (sección 5)
export const DEFAULT_DAILY_CAP = '1000000';
export const DEFAULT_MONTHLY_CAP = '5000000';

export type CapLimits = { daily: string; monthly: string };

// Mismo nombre que usa el seed de P1 (lib/db/seed-data.ts): { amount: "1000000" }
const CapParams = z.object({
  amount: z.string().refine(isMoneyText, 'tope con máximo dos decimales, sin puntos de miles'),
});

// Toma los topes de las reglas activas daily_cap y monthly_cap; si no hay, usa los de por defecto
export function capLimitsFromRules(rules: readonly Rule[]): CapLimits {
  const limitOf = (type: 'daily_cap' | 'monthly_cap', fallback: string): string => {
    const rule = rules.find((r) => r.type === type && r.active);
    return rule ? CapParams.parse(rule.params).amount : fallback;
  };
  return {
    daily: limitOf('daily_cap', DEFAULT_DAILY_CAP),
    monthly: limitOf('monthly_cap', DEFAULT_MONTHLY_CAP),
  };
}

export type MovedItem = { amount: Money; at: string };
export type MovedTotals = { today: string; month: string };

// Suma lo movido en pesos hoy y en el mes de `now`, en hora Bogotá
export function sumMoved(items: readonly MovedItem[], now: string): MovedTotals {
  const day = bogotaDay(now);
  const month = bogotaMonth(now);
  let today = new Decimal(0);
  let monthTotal = new Decimal(0);
  for (const item of items) {
    if (item.amount.currency !== 'COLt') continue;
    const value = toDecimal(item.amount.amount);
    if (bogotaMonth(item.at) !== month) continue;
    monthTotal = monthTotal.plus(value);
    if (bogotaDay(item.at) === day) today = today.plus(value);
  }
  return { today: toAmountText(today), month: toAmountText(monthTotal) };
}

export type CapRoom = { amount: Decimal; binding: 'daily' | 'monthly'; limit: Decimal };

// Cuánto queda antes de tocar el tope que más limita (nunca negativo)
export function capRoom(limits: CapLimits, moved: MovedTotals): CapRoom {
  const daily = toDecimal(limits.daily);
  const monthly = toDecimal(limits.monthly);
  const dailyRoom = Decimal.max(0, daily.minus(toDecimal(moved.today)));
  const monthlyRoom = Decimal.max(0, monthly.minus(toDecimal(moved.month)));
  return monthlyRoom.lt(dailyRoom)
    ? { amount: monthlyRoom, binding: 'monthly', limit: monthly }
    : { amount: dailyRoom, binding: 'daily', limit: daily };
}

const CAP_NAME = { daily: 'diario', monthly: 'mensual' } as const;

/** Lo que una propuesta cuenta contra los topes, en pesos. null si no se puede saber. */
export function copValue(p: Pick<ProposalDraft, 'amount' | 'inputs'>): Decimal | null {
  if (p.amount.currency === 'COLt') return toDecimal(p.amount.amount);
  const eq = p.inputs.copEquivalent;
  return eq && isMoneyText(eq) ? toDecimal(eq) : null;
}

// Recorta la propuesta al espacio que dejan los topes. null si no queda nada.
export function applyCaps(draft: ProposalDraft, limits: CapLimits, moved: MovedTotals): ProposalDraft | null {
  // Los topes se cuentan en pesos. Una propuesta en otra moneda necesita su equivalente en pesos
  // (inputs.copEquivalent, D15); sin él no se crea, así nada se salta el tope. Tampoco se recorta:
  // un reparto del pago a medias confunde más de lo que ayuda, así que si no cabe no se propone.
  if (draft.amount.currency !== 'COLt') {
    const value = copValue(draft);
    return value !== null && value.lte(capRoom(limits, moved).amount) ? draft : null;
  }
  const original = toDecimal(draft.amount.amount);
  const room = capRoom(limits, moved);
  if (original.lte(room.amount)) return draft;

  const capped = floorToPesos(room.amount);
  if (capped.lte(0)) return null;

  const balanceAfter = toDecimal(draft.balanceAfter.amount).plus(original.minus(capped));
  return {
    ...draft,
    amount: { ...draft.amount, amount: toAmountText(capped) },
    balanceAfter: { ...draft.balanceAfter, amount: toAmountText(balanceAfter) },
    inputs: {
      ...draft.inputs,
      originalAmount: toAmountText(original),
      cap: room.binding,
      capLimit: toAmountText(room.limit),
      capRoom: toAmountText(room.amount),
    },
    calculation:
      `${draft.calculation} → recortado a ${formatCop(capped)} por el tope ${CAP_NAME[room.binding]}` +
      ` (quedan ${formatCop(room.amount)} de ${formatCop(room.limit)})`,
  };
}
