// "¿Cuándo llego a mi meta?" (/reglas, P2). Con el % de ahorro del reparto del pago (income_split),
// cuántos meses le faltan a la meta de ahorro y en qué mes llega. Función pura, sin base ni red:
// /reglas la usa en el navegador mientras Francisco escribe, antes de guardar.
// Supone un pago al mes del mismo tamaño que el último. Es una estimación, no una promesa.
import Decimal from 'decimal.js';
import type { Proposal } from '@/contratos';
import { bogotaMonth } from './bogota';
import { envelopeFor, type Envelope } from './goals';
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
// Sin una regla que aparte cada mes, el ritmo sale de lo que Francisco de verdad le abonó en los últimos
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

/**
 * Los abonos que recibió un sobre, sacados de la bitácora: operaciones en success (o envelope_only, que
 * no pasa por Belo) con la misma regla con la que el orquestador abona (`creditFor`): el reparto del pago
 * abona a varios sobres; un envío por belotag y un cambio de moneda sin sobre no abonan; lo demás va al
 * sobre de la propuesta o a la primera meta en su moneda (`envelopeFor`).
 */
export function goalDeposits(
  envelopeId: string,
  log: readonly { proposal: Proposal; operation?: { status: string; updatedAt: string } }[],
  envelopes: readonly Envelope[],
): Deposit[] {
  const target = envelopes.find((e) => e.id === envelopeId);
  if (!target) return [];
  const out: Deposit[] = [];
  for (const { proposal: p, operation } of log) {
    if (operation?.status !== 'success') continue;
    const at = operation.updatedAt;
    if (p.envelopes?.length) {
      for (const c of p.envelopes) {
        if (c.envelopeId === envelopeId && c.amount.currency === target.currency) out.push({ amount: c.amount.amount, at });
      }
      continue;
    }
    if (p.action === 'transfer_belotag') continue;
    if (p.action === 'convert' && !p.to?.envelopeId && (p.ruleType === 'manual_transfer' || p.ruleType === 'fx_alert')) continue;
    const dest = envelopeFor(p, envelopes);
    if (dest?.id === envelopeId && dest.currency === p.amount.currency) out.push({ amount: p.amount.amount, at });
  }
  return out;
}

// "2026-11" + 14 → "2028-01"
export function addMonths(yearMonth: string, months: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
