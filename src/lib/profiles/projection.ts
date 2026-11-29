// Proyección a 3, 6 y 12 meses del comparador de perfiles (/perfiles, P2). Repite el mismo reparto del
// pago cada mes (lo que propuso el motor en el día del guion) y suma lo apartado en dólares. Función pura.
// Supone el mismo pago cada mes y que Francisco aprueba cada reparto. Es una estimación, no una promesa.
import { goalEta, type GoalEta } from '@/lib/engine/goal-eta';
import { toAmountText, toDecimal } from '@/lib/engine/money';

export const HORIZONS = [3, 6, 12] as const;

export type ProjectionInput = {
  savePerMonth: string; // USD que el reparto aparta para ahorro cada pago ("0.00" si el reparto no se propone)
  taxPerMonth: string; // USD para impuestos cada pago
  savedNow: string; // lo que ya tiene el sobre de ahorro
  goal: { target: string; income: string; savePercent: string; now: string } | null; // meta del sobre de ahorro
};

export type ProjectionRow = { months: number; saved: string; tax: string };

export type Projection = {
  rows: ProjectionRow[];
  eta: GoalEta | null; // cuándo llega a la meta de ahorro; null si no aparta nada
};

export function projectSavings(input: ProjectionInput): Projection {
  const save = toDecimal(input.savePerMonth);
  const tax = toDecimal(input.taxPerMonth);
  const start = toDecimal(input.savedNow);
  const rows = HORIZONS.map((months) => ({
    months,
    saved: toAmountText(start.plus(save.times(months))),
    tax: toAmountText(tax.times(months)),
  }));
  const eta =
    save.gt(0) && input.goal
      ? goalEta({ target: input.goal.target, balance: input.savedNow, income: input.goal.income, savePercent: input.goal.savePercent, now: input.goal.now })
      : null;
  return { rows, eta };
}
