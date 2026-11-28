// H-10 Regla de saldo ocioso: si el saldo en pesos lleva quieto el tiempo de la regla, propone
// apartar un % de lo que pasa del colchón. Función pura: no toca la base, la red ni el reloj real.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Proposal, Rule, WatchEvent } from '@/contratos';
import {
  floorToPesos,
  formatCop,
  formatPercent,
  isDecimalText,
  isMoneyText,
  toAmountText,
  toDecimal,
} from './money';

// Lo que arma el motor. id, status y expiresAt los pone el orquestador al guardarla (H-20).
export type ProposalDraft = Omit<Proposal, 'id' | 'status' | 'expiresAt'>;

type IdleBalanceEvent = Extract<WatchEvent, { kind: 'idle_balance' }>;

export type IdleBalanceInput = {
  userId: string;
  event: IdleBalanceEvent;
  rule: Rule;
  now: string; // hora del reloj simulado, ISO 8601
  existingIdemKeys: ReadonlySet<string>; // llaves de propuestas ya creadas
};

const decimalText = z.string().refine(isDecimalText, 'debe ser un string decimal');

const IdleBalanceParams = z.object({
  cushion: z.string().refine(isMoneyText, 'monto con máximo dos decimales, sin puntos de miles'),
  idleHours: decimalText,
  percent: decimalText.refine((p) => {
    const d = new Decimal(p);
    return d.gt(0) && d.lte(100);
  }, 'el porcentaje va entre 0 y 100'),
});

// Día calendario en Bogotá (UTC-5, sin horario de verano): "2026-11-28"
function bogotaDay(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso));
}

// Una propuesta de saldo ocioso por usuario y por día
export function idleBalanceIdemKey(userId: string, now: string): string {
  return `${userId}:idle_balance:${bogotaDay(now)}`;
}

export function evaluateIdleBalance(input: IdleBalanceInput): ProposalDraft | null {
  const { userId, event, rule, now, existingIdemKeys } = input;

  if (rule.type !== 'idle_balance' || !rule.active) return null;
  // El colchón es en pesos: la regla solo mira el saldo en COLt
  if (event.available.currency !== 'COLt') return null;

  const params = IdleBalanceParams.parse(rule.params);
  const cushion = toDecimal(params.cushion);
  const idleHours = toDecimal(params.idleHours);
  const percent = toDecimal(params.percent);
  const balance = toDecimal(event.available.amount);

  // ¿Lleva quieto el tiempo suficiente?
  const nowMs = new Date(now).getTime();
  const idleSinceMs = new Date(event.idleSince).getTime();
  // Una fecha inválida da NaN, y NaN.lt(x) es false: sin esto se saltaría la regla de horas
  if (Number.isNaN(nowMs) || Number.isNaN(idleSinceMs)) {
    throw new Error(`Fecha inválida: now="${now}", idleSince="${event.idleSince}"`);
  }
  const idleMs = nowMs - idleSinceMs;
  const elapsedHours = new Decimal(idleMs).div(3_600_000);
  if (elapsedHours.lt(idleHours)) return null;

  const excess = balance.minus(cushion);
  if (excess.lte(0)) return null;

  const amount = floorToPesos(excess.times(percent).div(100));
  if (amount.lte(0)) return null;

  const idemKey = idleBalanceIdemKey(userId, now);
  if (existingIdemKeys.has(idemKey)) return null;

  const balanceAfter = balance.minus(amount);

  return {
    userId,
    ruleType: 'idle_balance',
    // [por confirmar] Apartar = convertir a USDT para que pase por preview y aprobación en Belo.
    // Alternativa: 'envelope_only' (sobre virtual, sin mover plata). Lo decide P1 (Mateo).
    action: 'convert',
    amount: { amount: toAmountText(amount), currency: 'COLt' },
    to: { currency: 'USDT' },
    inputs: {
      balance: toAmountText(balance),
      cushion: toAmountText(cushion),
      idleHours: idleHours.toFixed(),
      elapsedHours: elapsedHours.toDecimalPlaces(1, Decimal.ROUND_DOWN).toFixed(),
      percent: percent.toFixed(),
    },
    calculation:
      `${formatCop(balance)} - ${formatCop(cushion)} = ${formatCop(excess)}` +
      ` × ${formatPercent(percent)} = ${formatCop(amount)}`,
    balanceAfter: { amount: toAmountText(balanceAfter), currency: 'COLt' },
    idemKey,
  };
}
