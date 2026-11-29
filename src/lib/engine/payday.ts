// H-12 Regla de quincena: cuando entra un ingreso, propone apartar un % antes de que se gaste.
// Función pura. Una propuesta por ingreso (la llave usa el id del movimiento).
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Money, Rule, WatchEvent } from '@/contratos';
import type { ProposalDraft } from './idle-balance';
import { floorToPesos, formatCop, formatPercent, isDecimalText, isMoneyText, toAmountText, toDecimal } from './money';

type IncomeEvent = Extract<WatchEvent, { kind: 'income_detected' }>;

export type PaydayInput = {
  userId: string;
  rule: Rule;
  event: IncomeEvent;
  balance: Money; // saldo en COLt después de recibir el ingreso
  existingIdemKeys: ReadonlySet<string>;
};

const PaydayParams = z.object({
  percent: z
    .string()
    .refine(isDecimalText, 'debe ser un string decimal')
    .refine((p) => {
      const d = new Decimal(p);
      return d.gt(0) && d.lte(100);
    }, 'el porcentaje va entre 0 y 100'),
  // Ingresos menores a este monto no disparan la regla (por defecto, cualquiera)
  minIncome: z.string().refine(isMoneyText, 'monto con máximo dos decimales, sin puntos de miles').optional(),
  envelopeId: z.string().optional(),
});

export function paydayIdemKey(userId: string, txId: string): string {
  return `${userId}:payday:${txId}`;
}

export function evaluatePayday(input: PaydayInput): ProposalDraft | null {
  const { userId, rule, event, balance, existingIdemKeys } = input;
  if (rule.type !== 'payday' || !rule.active) return null;
  if (event.amount.currency !== 'COLt' || balance.currency !== 'COLt') return null;

  const params = PaydayParams.parse(rule.params);
  const income = toDecimal(event.amount.amount);
  if (params.minIncome && income.lt(toDecimal(params.minIncome))) return null;

  const idemKey = paydayIdemKey(userId, event.txId);
  if (existingIdemKeys.has(idemKey)) return null;

  const percent = toDecimal(params.percent);
  const amount = floorToPesos(income.times(percent).div(100));
  if (amount.lte(0)) return null;

  const current = toDecimal(balance.amount);
  // Si el ingreso ya se gastó, no se propone apartar plata que no está
  if (amount.gt(current)) return null;

  return {
    userId,
    ruleType: 'payday',
    // [por confirmar] Igual que H-10: apartar = convertir a USDT (ver idle-balance.ts)
    action: 'convert',
    amount: { amount: toAmountText(amount), currency: 'COLt' },
    to: { currency: 'USDT', ...(params.envelopeId ? { envelopeId: params.envelopeId } : {}) },
    inputs: {
      income: toAmountText(income),
      incomeTxId: event.txId,
      percent: percent.toFixed(),
      balance: toAmountText(current),
    },
    calculation: `$${formatCop(income)} × ${formatPercent(percent)} = $${formatCop(amount)}`,
    balanceAfter: { amount: toAmountText(current.minus(amount)), currency: 'COLt' },
    idemKey,
  };
}
