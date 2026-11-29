// D15 Reparto del pago: cuando a Francisco le llega su pago en dólares, el agente propone apartar un %
// para impuestos y otro para ahorro (los dos se quedan en USDT, marcados en sobres) y cambiar el resto
// a pesos con la tasa del momento. Función pura: una propuesta por pago (la llave usa el id del movimiento).
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Money, Rule, WatchEvent } from '@/contratos';
import type { ProposalDraft } from './idle-balance';
import { floorToPesos, formatCop, formatPercent, isDecimalText, isMoneyText, toAmountText, toDecimal } from './money';

type IncomeEvent = Extract<WatchEvent, { kind: 'income_detected' }>;

export type IncomeSplitInput = {
  userId: string;
  rule: Rule;
  event: IncomeEvent;
  usdtBalance: Money; // saldo en USDT después de recibir el pago
  copPerUsdt: string; // tasa del momento (BeloClient.getFxRate)
  existingIdemKeys: ReadonlySet<string>;
};

const Percent = z
  .string()
  .refine(isDecimalText, 'debe ser un string decimal')
  .refine((p) => new Decimal(p).gte(0) && new Decimal(p).lt(100), 'el porcentaje va entre 0 y 100');

const IncomeSplitParams = z
  .object({
    taxPercent: Percent,
    savePercent: Percent,
    taxEnvelopeId: z.string().min(1),
    saveEnvelopeId: z.string().min(1),
    // Pesos que necesita para el mes. Solo se cambia eso; lo demás queda libre en dólares para cambiarlo
    // cuando la tasa convenga (alerta de tasa). Sin este dato se cambia todo lo que no es impuestos ni ahorro.
    monthlyPesos: z.string().refine(isMoneyText, 'monto con máximo dos decimales, sin puntos de miles').optional(),
  })
  .refine((p) => new Decimal(p.taxPercent).plus(p.savePercent).lt(100), 'impuestos + ahorro debe ser menos de 100%');

export function incomeSplitIdemKey(userId: string, txId: string): string {
  return `${userId}:income_split:${txId}`;
}

// Centavos de dólar hacia abajo: nunca se aparta más de lo que llegó
const floorCents = (d: Decimal) => d.toDecimalPlaces(2, Decimal.ROUND_DOWN);
const usd = (d: Decimal) => `USD ${formatCop(d)}`;

export function evaluateIncomeSplit(input: IncomeSplitInput): ProposalDraft | null {
  const { userId, rule, event, usdtBalance, copPerUsdt, existingIdemKeys } = input;
  if (rule.type !== 'income_split' || !rule.active) return null;
  if (event.amount.currency !== 'USDT' || usdtBalance.currency !== 'USDT') return null;

  const params = IncomeSplitParams.parse(rule.params);
  const idemKey = incomeSplitIdemKey(userId, event.txId);
  if (existingIdemKeys.has(idemKey)) return null;

  const income = toDecimal(event.amount.amount);
  const rate = toDecimal(copPerUsdt);
  if (income.lte(0) || rate.lte(0)) return null;

  const taxPct = toDecimal(params.taxPercent);
  const savePct = toDecimal(params.savePercent);
  const tax = floorCents(income.times(taxPct).div(100));
  const save = floorCents(income.times(savePct).div(100));
  const rest = income.minus(tax).minus(save);
  // Lo del mes en dólares, redondeado hacia arriba al centavo para que lleguen completos los pesos
  const forMonth = params.monthlyPesos
    ? toDecimal(params.monthlyPesos).div(rate).toDecimalPlaces(2, Decimal.ROUND_UP)
    : rest;
  const toPesos = Decimal.min(rest, forMonth);
  const free = rest.minus(toPesos);
  const balance = toDecimal(usdtBalance.amount);
  // Si el pago ya se gastó o se movió, no se propone cambiar plata que no está
  if (toPesos.lte(0) || toPesos.gt(balance)) return null;
  const pesos = floorToPesos(toPesos.times(rate));

  return {
    userId,
    ruleType: 'income_split',
    action: 'convert',
    amount: { amount: toAmountText(toPesos), currency: 'USDT' },
    to: { currency: 'COLt' },
    envelopes: [
      ...(tax.gt(0) ? [{ envelopeId: params.taxEnvelopeId, amount: { amount: toAmountText(tax), currency: 'USDT' as const } }] : []),
      ...(save.gt(0) ? [{ envelopeId: params.saveEnvelopeId, amount: { amount: toAmountText(save), currency: 'USDT' as const } }] : []),
    ],
    inputs: {
      income: toAmountText(income),
      incomeTxId: event.txId,
      taxPercent: taxPct.toFixed(),
      savePercent: savePct.toFixed(),
      tax: toAmountText(tax),
      save: toAmountText(save),
      rate: toAmountText(rate),
      free: toAmountText(free), // queda libre en dólares para cambiar cuando convenga
      // Lo que cuenta contra los topes, que se llevan en pesos (caps.ts)
      copEquivalent: toAmountText(pesos),
    },
    calculation:
      `${usd(income)} − ${formatPercent(taxPct)} impuestos (${usd(tax)}) − ${formatPercent(savePct)} ahorro (${usd(save)})` +
      (free.gt(0) ? ` − libres (${usd(free)})` : '') +
      ` = ${usd(toPesos)} × $${formatCop(rate)} = $${formatCop(pesos)}`,
    balanceAfter: { amount: toAmountText(balance.minus(toPesos)), currency: 'USDT' },
    idemKey,
  };
}
