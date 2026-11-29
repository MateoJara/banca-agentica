// D15 Alerta de tasa: cuando el dólar está por encima del promedio del mes, el agente propone cambiar
// una parte de los dólares libres (los que no están apartados para impuestos ni ahorro). No promete que
// vaya a seguir subiendo: por eso propone solo una parte. Una alerta al día como mucho, para no cansar.
// Función pura.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Money, Rule, WatchEvent } from '@/contratos';
import { bogotaDay } from './bogota';
import type { ProposalDraft } from './idle-balance';
import { floorToPesos, formatCop, isDecimalText, toAmountText, toDecimal } from './money';

type FxEvent = Extract<WatchEvent, { kind: 'fx_rate' }>;

export type FxAlertInput = {
  userId: string;
  rule: Rule;
  event: FxEvent;
  usdtBalance: Money; // todo el saldo en USDT
  reservedUsdt: string; // lo marcado en sobres en USDT (impuestos y ahorro): no se toca
  now: string;
  existingIdemKeys: ReadonlySet<string>;
};

const Pct = z.string().refine(isDecimalText, 'debe ser un string decimal');
const FxAlertParams = z.object({
  minAboveAvgPercent: Pct, // cuánto por encima del promedio tiene que estar el dólar
  convertPercent: Pct.refine((p) => new Decimal(p).gt(0) && new Decimal(p).lte(100), 'entre 0 y 100'),
  minFreeUsdt: Pct.optional(), // con menos dólares libres que esto no vale la pena avisar
});

export function fxAlertIdemKey(userId: string, now: string): string {
  return `${userId}:fx_alert:${bogotaDay(now)}`;
}

export function evaluateFxAlert(input: FxAlertInput): ProposalDraft | null {
  const { userId, rule, event, usdtBalance, reservedUsdt, now, existingIdemKeys } = input;
  if (rule.type !== 'fx_alert' || !rule.active || usdtBalance.currency !== 'USDT') return null;
  const params = FxAlertParams.parse(rule.params);

  const idemKey = fxAlertIdemKey(userId, now);
  if (existingIdemKeys.has(idemKey)) return null;

  const rate = toDecimal(event.copPerUsdt);
  const avg = toDecimal(event.avg30d);
  if (rate.lte(0) || avg.lte(0)) return null;
  const abovePct = rate.minus(avg).div(avg).times(100);
  if (abovePct.lt(toDecimal(params.minAboveAvgPercent))) return null;

  const free = Decimal.max(0, toDecimal(usdtBalance.amount).minus(toDecimal(reservedUsdt)));
  if (free.lte(0) || free.lt(toDecimal(params.minFreeUsdt ?? '0'))) return null;

  const amount = free.times(toDecimal(params.convertPercent)).div(100).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  if (amount.lte(0)) return null;
  const pesos = floorToPesos(amount.times(rate));
  const extra = floorToPesos(amount.times(rate.minus(avg)));
  const pctText = abovePct.toDecimalPlaces(1, Decimal.ROUND_DOWN).toFixed().replace('.', ',');

  return {
    userId,
    ruleType: 'fx_alert',
    action: 'convert',
    amount: { amount: toAmountText(amount), currency: 'USDT' },
    to: { currency: 'COLt' },
    inputs: {
      rate: toAmountText(rate),
      avg30d: toAmountText(avg),
      abovePercent: pctText,
      free: toAmountText(free),
      convertPercent: toDecimal(params.convertPercent).toFixed(),
      extraVsAvg: toAmountText(extra),
      copEquivalent: toAmountText(pesos), // cuenta contra los topes en pesos
    },
    calculation:
      `dólar a $${formatCop(rate)}, ${pctText}% sobre el promedio de $${formatCop(avg)} · ` +
      `USD ${formatCop(amount)} × $${formatCop(rate)} = $${formatCop(pesos)} ` +
      `(USD ${formatCop(amount)} × $${formatCop(rate.minus(avg))} de diferencia = $${formatCop(extra)} más que al promedio)`,
    balanceAfter: { amount: toAmountText(toDecimal(usdtBalance.amount).minus(amount)), currency: 'USDT' },
    idemKey,
  };
}
