// D15 Recordatorio de pago: un día antes de que venza un pago fijo (arriendo, internet), el agente se lo
// recuerda y le propone pagarlo por belotag. Función pura. Un recordatorio por pago y vencimiento.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Money, Rule } from '@/contratos';
import { bogotaDay } from './bogota';
import type { ProposalDraft } from './idle-balance';
import { formatCop, isDecimalText, toAmountText, toDecimal } from './money';

// Mismo formato que SeedBill (lib/db/seed-data)
export type Bill = {
  id: string;
  name: string;
  belotag?: string; // sin belotag (Netflix, una tarjeta) el agente solo avisa, no propone pagar
  amount?: string; // sin monto solo avisa la fecha
  currency: 'COLt' | 'USDT';
  dueDay: number; // día del mes en que vence
};

export type BillReminderInput = {
  userId: string;
  rule: Rule;
  bills: readonly Bill[];
  balance: Money; // saldo en pesos
  now: string;
  existingIdemKeys: ReadonlySet<string>;
};

const BillParams = z.object({
  daysBefore: z.string().refine(isDecimalText, 'debe ser un número').refine((d) => new Decimal(d).gte(0) && new Decimal(d).lte(10), 'entre 0 y 10'),
});

const DAY_MS = 24 * 60 * 60_000;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Próximo vencimiento (YYYY-MM-DD, hora Bogotá) desde hoy, ajustado al último día del mes si hace falta. */
export function nextDueDate(dueDay: number, now: string): string {
  const [y, m, d] = bogotaDay(now).split('-').map(Number);
  const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate(); // month 1-12
  const make = (year: number, month: number) => {
    const day = Math.min(dueDay, lastDay(year, month));
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  const thisMonth = make(y, m);
  if (Number(thisMonth.slice(8)) >= d) return thisMonth;
  return m === 12 ? make(y + 1, 1) : make(y, m + 1);
}

/** Días enteros entre hoy y el vencimiento, en hora Bogotá. */
export function daysUntil(dueDate: string, now: string): number {
  return Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${bogotaDay(now)}T00:00:00Z`)) / DAY_MS);
}

export function billIdemKey(userId: string, billId: string, dueDate: string): string {
  return `${userId}:bill:${billId}:${dueDate}`;
}

export function dueDateText(dueDate: string): string {
  const [, m, d] = dueDate.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** El primer pago que vence dentro del plazo, todavía sin recordar y que alcanza a pagarse. */
export function evaluateBillReminders(input: BillReminderInput): ProposalDraft | null {
  const { userId, rule, bills, balance, now, existingIdemKeys } = input;
  if (rule.type !== 'bill_reminder' || !rule.active || balance.currency !== 'COLt') return null;
  const { daysBefore } = BillParams.parse(rule.params);
  const window = Number(daysBefore); // días, no plata

  const due = bills
    .filter((b) => b.currency === 'COLt' && b.belotag && b.amount)
    .map((b) => ({ bill: b, dueDate: nextDueDate(b.dueDay, now) }))
    .map((x) => ({ ...x, days: daysUntil(x.dueDate, now) }))
    .filter((x) => x.days >= 0 && x.days <= window)
    .sort((a, b) => a.days - b.days);

  for (const { bill, dueDate, days } of due) {
    const idemKey = billIdemKey(userId, bill.id, dueDate);
    if (existingIdemKeys.has(idemKey)) continue;
    const amount = toDecimal(bill.amount!);
    const current = toDecimal(balance.amount);
    // Si no alcanza, no se propone un pago que Belo va a rechazar
    if (amount.lte(0) || amount.gt(current)) continue;
    return {
      userId,
      ruleType: 'bill_reminder',
      action: 'transfer_belotag',
      amount: { amount: toAmountText(amount), currency: 'COLt' },
      to: { belotag: bill.belotag! },
      inputs: {
        bill: bill.name,
        billId: bill.id,
        dueDate,
        daysLeft: String(days),
        balance: toAmountText(current),
      },
      calculation: `${bill.name}: $${formatCop(amount)} a ${bill.belotag}, vence el ${dueDateText(dueDate)}`,
      balanceAfter: { amount: toAmountText(current.minus(amount)), currency: 'COLt' },
      idemKey,
    };
  }
  return null;
}

/** Pagos que solo se avisan (sin belotag, en dólares o sin monto) y vencen dentro del plazo. */
export function dueNotices(bills: readonly Bill[], now: string, daysBefore: number) {
  return bills
    .filter((b) => !(b.currency === 'COLt' && b.belotag && b.amount))
    .map((b) => ({ bill: b, dueDate: nextDueDate(b.dueDay, now) }))
    .map((x) => ({ ...x, days: daysUntil(x.dueDate, now) }))
    .filter((x) => x.days >= 0 && x.days <= daysBefore);
}

/** Un pago en dólares en pesos: con la tasa de hoy y con el promedio del mes. */
export function usdBillInPesos(amountUsd: string, copPerUsdt: string, avg30d: string) {
  const amount = toDecimal(amountUsd);
  return {
    today: toAmountText(amount.times(toDecimal(copPerUsdt)).toDecimalPlaces(0, Decimal.ROUND_DOWN)),
    atAvg: toAmountText(amount.times(toDecimal(avg30d)).toDecimalPlaces(0, Decimal.ROUND_DOWN)),
  };
}

const NewBill = z.object({
  name: z.string().trim().min(2).max(40),
  dueDay: z.number().int().min(1).max(31),
  amount: z
    .object({ amount: z.string().regex(/^\d+(\.\d{1,2})?$/), currency: z.enum(['COLt', 'USDT']) })
    .optional(),
});

/** Valida un recordatorio nuevo. Lanza error con el motivo en español si no sirve. */
export function parseNewBill(input: unknown): z.infer<typeof NewBill> {
  const r = NewBill.safeParse(input);
  if (!r.success) throw new Error('Ese recordatorio no lo pude guardar: necesito el nombre y un día del mes entre 1 y 31');
  if (r.data.amount && toDecimal(r.data.amount.amount).lte(0)) throw new Error('El monto debe ser mayor que cero');
  return r.data;
}
