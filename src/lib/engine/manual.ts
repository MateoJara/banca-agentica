// Pedidos directos de Francisco por el chat (D15, cerebro v2): "cambia 100 dólares a pesos" y "aparta 200 mil
// para el viaje". Funciones puras: arman el borrador con la cuenta; el orquestador aplica topes y estados,
// y lo que mueve plata se aprueba en Belo como siempre.
import Decimal from 'decimal.js';
import type { Currency, Money } from '@/contratos';
import type { ProposalDraft } from './idle-balance';
import { floorToPesos, formatCop, toAmountText, toDecimal } from './money';

const usd = (d: Decimal) => `USD ${formatCop(d.toDecimalPlaces(2, Decimal.ROUND_DOWN))}`;
const cop = (d: Decimal) => `$${formatCop(d)}`;

export type ConvertInput = {
  userId: string;
  amount: Money; // lo que sale (USDT para pasar a pesos, COLt para pasar a dólares)
  to: Currency;
  balance: Money; // saldo de la moneda que sale
  copPerUsdt: string;
  avg30d: string;
  now: string;
};

/** null si no alcanza el saldo. Lanza error con el motivo en español si el pedido no tiene sentido. */
export function buildConvertDraft(input: ConvertInput): ProposalDraft | null {
  const { userId, amount, to, balance, now } = input;
  if (amount.currency === to) throw new Error('Para cambiar necesito dos monedas distintas: pesos y dólares');
  if (balance.currency !== amount.currency) throw new Error('El saldo no es de la moneda que quieres cambiar');
  const value = toDecimal(amount.amount);
  const rate = toDecimal(input.copPerUsdt);
  const avg = toDecimal(input.avg30d);
  if (value.lte(0)) throw new Error('El monto debe ser mayor que cero');
  if (rate.lte(0)) throw new Error('No tengo la tasa del dólar en este momento');
  const current = toDecimal(balance.amount);
  if (value.gt(current)) return null;

  const toPesos = amount.currency === 'USDT';
  // Lo que recibe, hacia abajo (nunca se promete de más)
  const received = toPesos ? floorToPesos(value.times(rate)) : value.div(rate).toDecimalPlaces(2, Decimal.ROUND_DOWN);
  const copEquivalent = toPesos ? received : value; // lo que cuenta contra los topes, en pesos
  const atAvg = toPesos ? floorToPesos(value.times(avg)) : value.div(avg).toDecimalPlaces(2, Decimal.ROUND_DOWN);

  return {
    userId,
    ruleType: 'manual_transfer',
    action: 'convert',
    amount: { amount: toAmountText(value), currency: amount.currency },
    to: { currency: to },
    inputs: {
      direction: toPesos ? 'to_cop' : 'to_usdt',
      rate: toAmountText(rate),
      avg30d: toAmountText(avg),
      received: toAmountText(received),
      receivedAtAvg: toAmountText(atAvg),
      copEquivalent: toAmountText(copEquivalent),
    },
    calculation: toPesos
      ? `${usd(value)} × ${cop(rate)} = ${cop(received)}`
      : `${cop(value)} ÷ ${cop(rate)} = ${usd(received)}`,
    balanceAfter: { amount: toAmountText(current.minus(value)), currency: amount.currency },
    // Un mismo pedido en el mismo minuto no se duplica
    idemKey: `${userId}:manual_convert:${now.slice(0, 16)}:${amount.currency}:${toAmountText(value)}`,
  };
}

export type GoalDepositInput = {
  userId: string;
  envelopeId: string;
  envelopeName: string;
  amount: Money;
  available: Money; // saldo libre de esa moneda (lo que no está ya marcado en otros sobres)
  now: string;
};

/** Abono a una meta: un sobre virtual, no mueve plata en Belo. null si no alcanza lo libre. */
export function buildGoalDepositDraft(input: GoalDepositInput): ProposalDraft | null {
  const { userId, envelopeId, envelopeName, amount, available, now } = input;
  if (amount.currency !== available.currency) throw new Error('La meta y el monto van en monedas distintas');
  const value = toDecimal(amount.amount);
  if (value.lte(0)) throw new Error('El monto debe ser mayor que cero');
  const free = toDecimal(available.amount);
  if (value.gt(free)) return null;
  const money = amount.currency === 'COLt' ? cop(value) : usd(value);
  return {
    userId,
    ruleType: 'manual_transfer',
    action: 'envelope_only',
    amount: { amount: toAmountText(value), currency: amount.currency },
    to: { envelopeId },
    inputs: { goal: envelopeName, free: toAmountText(free) },
    calculation: `${money} para ${envelopeName}`,
    balanceAfter: { amount: toAmountText(free.minus(value)), currency: amount.currency },
    idemKey: `${userId}:goal_deposit:${envelopeId}:${now.slice(0, 16)}:${toAmountText(value)}`,
  };
}

/** Cuánto le toma una meta apartando un % de su pago mensual en pesos. Meses enteros hacia arriba. */
export function monthsToGoal(target: string, monthlyIncomePesos: string, percent: string): { perMonth: string; months: number } | null {
  const perMonth = floorToPesos(toDecimal(monthlyIncomePesos).times(toDecimal(percent)).div(100));
  if (perMonth.lte(0)) return null;
  const months = toDecimal(target).div(perMonth).ceil().toNumber(); // número de meses, no plata
  return { perMonth: toAmountText(perMonth), months };
}
