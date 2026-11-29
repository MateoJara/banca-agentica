// H-13 Metas con sobres virtuales. Un sobre es una etiqueta sobre el saldo, no una cuenta de Belo.
// Funciones puras: progreso de cada meta y abono al sobre cuando una operación termina en success.
import Decimal from 'decimal.js';
import type { Currency, Money, Proposal } from '@/contratos';
import { z } from 'zod';
import { isDecimalText, toAmountText, toDecimal } from './money';

// Misma forma que la tabla envelopes y el seed de P1 (lib/db), con id
export type Envelope = {
  id: string;
  name: string;
  kind: 'goal' | 'round_up' | 'general';
  target: string | null;
  balance: string;
  currency: Currency;
  deadline?: string; // fecha estimada de la meta, "2027-03-31" (opcional)
};

export type GoalProgress = {
  id: string;
  name: string;
  saved: string;
  target: string;
  percent: number;
  currency: Currency;
  deadline?: string;
  // #21: lo que el sobre dice tener pero ya no está en el saldo (Francisco gastó de ahí). Solo si es > 0.
  short?: string;
};

// #21 Un sobre es una etiqueta sobre el saldo (D6): nunca puede tener más de lo que hay en Belo. En cada
// moneda, el saldo cubre los sobres en el orden en que se crearon; lo que no alcanza queda como `short`.
// No cambia los sobres guardados: si vuelve a entrar plata, el sobre vuelve a estar completo.
export type EnvelopeCoverage = { covered: string; short: string };

export function coverEnvelopes(
  envelopes: readonly Envelope[],
  balances: readonly { currency: Currency; available: string }[],
): Map<string, EnvelopeCoverage> {
  const left = new Map(balances.map((b) => [b.currency, Decimal.max(toDecimal(b.available), 0)]));
  const out = new Map<string, EnvelopeCoverage>();
  for (const e of envelopes) {
    const want = toDecimal(e.balance);
    const has = left.get(e.currency) ?? new Decimal(0);
    const covered = Decimal.min(want, has);
    left.set(e.currency, has.minus(covered));
    out.set(e.id, { covered: toAmountText(covered), short: toAmountText(want.minus(covered)) });
  }
  return out;
}

/** #22 Cuánto está apartado en sobres en cada moneda, sin pasar del saldo (para "saldo" y "¿me alcanza?"). */
export function setAsideByCurrency(
  envelopes: readonly Envelope[],
  balances: readonly { currency: Currency; available: string }[],
): Money[] {
  const coverage = coverEnvelopes(envelopes, balances);
  const totals = new Map<Currency, Decimal>();
  for (const e of envelopes) {
    const c = coverage.get(e.id)!;
    totals.set(e.currency, (totals.get(e.currency) ?? new Decimal(0)).plus(toDecimal(c.covered)));
  }
  return [...totals].filter(([, v]) => v.gt(0)).map(([currency, v]) => ({ amount: toAmountText(v), currency }));
}

// Porcentaje entero hacia abajo, máximo 100: 930.000 de 3.000.000 = 31%
export function goalPercent(e: Envelope): number {
  if (e.target === null) return 0;
  const target = toDecimal(e.target);
  if (target.lte(0)) return 0;
  const pct = toDecimal(e.balance).div(target).times(100).toDecimalPlaces(0, Decimal.ROUND_DOWN);
  return Decimal.min(pct, 100).toNumber(); // porcentaje para mostrar, no es plata
}

// Solo los sobres con meta, en el orden en que se crearon. Con `balances`, lo ahorrado no pasa del saldo (#21).
export function goalsProgress(
  envelopes: readonly Envelope[],
  balances?: readonly { currency: Currency; available: string }[],
): GoalProgress[] {
  const coverage = balances ? coverEnvelopes(envelopes, balances) : undefined;
  return envelopes
    .filter((e) => e.kind === 'goal' && e.target !== null)
    .map((e) => {
      const c = coverage?.get(e.id);
      const saved = c ? c.covered : e.balance;
      const short = c && toDecimal(c.short).gt(0) ? c.short : undefined;
      return {
        id: e.id,
        name: e.name,
        saved,
        target: e.target!,
        percent: goalPercent({ ...e, balance: saved }),
        currency: e.currency,
        ...(e.deadline ? { deadline: e.deadline } : {}),
        ...(short ? { short } : {}),
      };
    });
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

// Cuánto apartar por semana para llegar a la meta en la fecha estimada. null si no hay fecha, si ya
// pasó o si la meta ya se cumplió. Se redondea hacia arriba a pesos: apartar de menos no la cumple.
export function suggestedWeekly(goal: Pick<Envelope, 'target' | 'balance' | 'deadline'>, now: string): string | null {
  if (goal.target === null || !goal.deadline) return null;
  const missing = toDecimal(goal.target).minus(toDecimal(goal.balance));
  if (missing.lte(0)) return null;
  const end = Date.parse(`${goal.deadline}T23:59:59-05:00`);
  const weeks = new Decimal(end - Date.parse(now)).div(7 * 24 * 3_600_000);
  if (!weeks.isFinite() || weeks.lte(0)) return null;
  return toAmountText(missing.div(Decimal.max(weeks, 1)).toDecimalPlaces(0, Decimal.ROUND_UP));
}

// Lo que Francisco escribe al crear una meta en el panel. Los montos van como pesos enteros, sin puntos.
export const goalInputSchema = z.object({
  name: z.string().trim().min(1, 'Ponle un nombre a la meta').max(40, 'El nombre es muy largo (máximo 40 letras)'),
  target: z
    .string()
    .trim()
    .regex(/^\d+$/, 'El objetivo va en números, por ejemplo 3.500.000')
    .refine((v) => Number(v) >= 10_000 && Number(v) <= 10_000_000_000, 'El objetivo debe estar entre $10.000 y $10.000.000.000'),
  deadline: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha va como AAAA-MM-DD')
    .refine((v) => !Number.isNaN(Date.parse(`${v}T12:00:00-05:00`)), 'La fecha no existe')
    .optional(),
});
export type GoalInput = z.infer<typeof goalInputSchema>;

// Monto positivo en pesos para mover entre sobres ("11400" o "11400.50")
export function isPositiveAmount(value: string): boolean {
  return isDecimalText(value) && toDecimal(value).gt(0);
}
