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

// --- Metas que se llenan a mano (Viaje en pesos, abonos desde el chat) ------------------------------
// Sin una regla que aparte cada mes, el ritmo sale de lo que Laura de verdad le abonó en los últimos
// días. Lista para que el chat o /metas la usen; el motor no guarda nada.

export type Deposit = { amount: string; at: string }; // abono al sobre, en su moneda

export type PaceInput = {
  target: string;
  balance: string;
  deposits: readonly Deposit[];
  now: string;
  windowDays?: number; // cuántos días atrás se miran (30 por defecto)
};

export type PaceEta = GoalEta & { windowDays: number };

/**
 * A este ritmo, ¿cuándo llega? Suma lo abonado en la ventana, lo lleva a un mes de 30 días y calcula
 * como goalEta. null si no hubo abonos en la ventana, si la meta ya se cumplió o si tardaría más de 50 años.
 */
export function goalEtaFromPace(input: PaceInput): PaceEta | null {
  const windowDays = input.windowDays ?? 30;
  const nowMs = Date.parse(input.now);
  if (Number.isNaN(nowMs) || windowDays <= 0) return null;
  if (![input.target, input.balance].every(isDecimalText)) return null;
  const since = nowMs - windowDays * 86_400_000;
  let sum = new Decimal(0);
  for (const d of input.deposits) {
    const at = Date.parse(d.at);
    if (!isDecimalText(d.amount) || Number.isNaN(at) || at <= since || at > nowMs) continue;
    sum = sum.plus(toDecimal(d.amount));
  }
  if (sum.lte(0)) return null;
  const missing = toDecimal(input.target).minus(toDecimal(input.balance));
  if (missing.lte(0)) return null;
  // Ritmo mensual (30 días), centavos hacia abajo: estimar de más no la cumple
  const perMonth = sum.times(30).div(windowDays).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  if (perMonth.lte(0)) return null;
  const months = missing.div(perMonth).ceil().toNumber(); // número de meses, no plata
  if (months > MAX_MONTHS) return null;
  return {
    perMonth: toAmountText(perMonth),
    missing: toAmountText(missing),
    months,
    arrives: addMonths(bogotaMonth(input.now), months),
    windowDays,
  };
}

// "2026-11" + 14 → "2028-01"
export function addMonths(yearMonth: string, months: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
