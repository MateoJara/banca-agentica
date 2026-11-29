// "¿Cuándo llego a mi meta?" (/reglas, P2). Con el % de ahorro del reparto del pago (income_split),
// cuántos meses le faltan a la meta de ahorro y en qué mes llega. Función pura, sin base ni red:
// /reglas la usa en el navegador mientras Laura escribe, antes de guardar.
// Supone un pago al mes del mismo tamaño que el último. Es una estimación, no una promesa.
import Decimal from 'decimal.js';
import { bogotaMonth } from './bogota';
import { isDecimalText, toAmountText, toDecimal } from './money';

export type GoalEtaInput = {
  target: string; // objetivo de la meta, en la moneda del sobre (USDT para Ahorro)
  balance: string; // lo que ya tiene el sobre
  income: string; // pago mensual, en la misma moneda
  savePercent: string; // "20" o "22.5"
  now: string; // reloj de la demo (ISO)
};

export type GoalEta = {
  perMonth: string; // lo que se aparta cada mes
  missing: string; // lo que falta
  months: number; // meses enteros hacia arriba (un conteo, no plata)
  arrives: string; // "2028-01": mes en que se completa (hora de Colombia)
};

// Más allá de 50 años no tiene sentido mostrar una fecha
export const MAX_MONTHS = 600;

// null si falta un dato, si el % no aparta nada, si la meta ya está cumplida o si tardaría más de 50 años
export function goalEta(input: GoalEtaInput): GoalEta | null {
  const { target, balance, income, savePercent, now } = input;
  if (![target, balance, income, savePercent].every(isDecimalText) || Number.isNaN(Date.parse(now))) return null;
  const pct = toDecimal(savePercent);
  if (pct.lte(0) || pct.gte(100)) return null;
  const missing = toDecimal(target).minus(toDecimal(balance));
  if (missing.lte(0)) return null;
  // Centavos hacia abajo, igual que el reparto del pago (income-split.ts)
  const perMonth = toDecimal(income).times(pct).div(100).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  if (perMonth.lte(0)) return null;
  const months = missing.div(perMonth).ceil().toNumber(); // número de meses, no plata
  if (months > MAX_MONTHS) return null;
  return { perMonth: toAmountText(perMonth), missing: toAmountText(missing), months, arrives: addMonths(bogotaMonth(now), months) };
}

// "2026-11" + 14 → "2028-01"
export function addMonths(yearMonth: string, months: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
