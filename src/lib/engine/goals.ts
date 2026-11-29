// H-13 Metas con sobres virtuales. Un sobre es una etiqueta sobre el saldo, no una cuenta de Belo.
// Funciones puras: progreso de cada meta y abono al sobre cuando una operación termina en success.
import Decimal from 'decimal.js';
import type { Currency, Money, Proposal } from '@/contratos';
import { toAmountText, toDecimal } from './money';

// Misma forma que la tabla envelopes y el seed de P1 (lib/db), con id
export type Envelope = {
  id: string;
  name: string;
  kind: 'goal' | 'round_up' | 'general';
  target: string | null;
  balance: string;
  currency: Currency;
};

export type GoalProgress = { id: string; name: string; saved: string; target: string; percent: number; currency: Currency };

// Porcentaje entero hacia abajo, máximo 100: 930.000 de 3.000.000 = 31%
export function goalPercent(e: Envelope): number {
  if (e.target === null) return 0;
  const target = toDecimal(e.target);
  if (target.lte(0)) return 0;
  const pct = toDecimal(e.balance).div(target).times(100).toDecimalPlaces(0, Decimal.ROUND_DOWN);
  return Decimal.min(pct, 100).toNumber(); // porcentaje para mostrar, no es plata
}

// Solo los sobres con meta, en el orden en que se crearon
export function goalsProgress(envelopes: readonly Envelope[]): GoalProgress[] {
  return envelopes
    .filter((e) => e.kind === 'goal' && e.target !== null)
    .map((e) => ({ id: e.id, name: e.name, saved: e.balance, target: e.target!, percent: goalPercent(e), currency: e.currency }));
}

// A qué sobre va lo apartado: el que diga la propuesta; si no, el redondeo va al sobre de redondeo
// y lo demás a la primera meta. [por confirmar] con P1/P4 para el guion de la demo.
export function envelopeFor(
  p: Pick<Proposal, 'ruleType' | 'to' | 'amount'>,
  envelopes: readonly Envelope[],
): Envelope | undefined {
  if (p.to?.envelopeId) return envelopes.find((e) => e.id === p.to!.envelopeId);
  const kind = p.ruleType === 'round_up' ? 'round_up' : 'goal';
  // La primera meta en la misma moneda (D15: el sobre Ahorro va en dólares, Viaje en pesos)
  return envelopes.find((e) => e.kind === kind && e.currency === p.amount.currency);
}

// Suma el monto al sobre. Solo en la misma moneda: los sobres se llevan en pesos.
export function creditEnvelope(e: Envelope, amount: Money): Envelope {
  if (amount.currency !== e.currency) {
    throw new Error(`El sobre ${e.name} es en ${e.currency} y el monto en ${amount.currency}`);
  }
  return { ...e, balance: toAmountText(toDecimal(e.balance).plus(toDecimal(amount.amount))) };
}
