// D15 Resumen quincenal: qué entró, qué se cambió a pesos, qué se apartó, qué se pagó y cuánto se gastó
// en la quincena. Función pura: lee la bitácora del orquestador y los movimientos de Belo, no mueve nada.
import Decimal from 'decimal.js';
import type { Operation, Proposal } from '@/contratos';
import type { Balance, Tx } from '@/lib/belo/types';
import { bogotaDay } from './bogota';
import { toAmountText, toDecimal } from './money';

export type Period = { key: string; from: string; to: string }; // from/to = YYYY-MM-DD (Bogotá)

/** Quincena de `now`: del 1 al 15 o del 16 al último día del mes. */
export function periodOf(now: string): Period {
  const day = bogotaDay(now);
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  return d <= 15
    ? { key: `${ym}-q1`, from: `${ym}-01`, to: `${ym}-15` }
    : { key: `${ym}-q2`, from: `${ym}-16`, to: `${ym}-${String(last).padStart(2, '0')}` };
}

/** El 15 y el último día del mes se manda el resumen solo. */
export function isSummaryDay(now: string): boolean {
  const p = periodOf(now);
  return bogotaDay(now) === p.to;
}

export type Summary = {
  period: Period;
  incomeUsdt: string; // pagos en dólares que entraron
  convertedUsdt: string; // dólares cambiados a pesos por el agente
  convertedCop: string; // lo que llegó en pesos por esos cambios
  savedByEnvelope: { envelopeId: string; amount: string; currency: 'COLt' | 'USDT' }[];
  bills: { name: string; amount: string }[]; // pagos fijos hechos con el agente
  spentCop: string; // gastos en pesos por fuera del agente
  balances: Balance[];
};

export function buildSummary(input: {
  now: string;
  log: readonly { proposal: Proposal; operation?: Operation }[];
  txs: readonly Tx[];
  balances: Balance[];
  agentOpPrefix: string;
}): Summary {
  const period = periodOf(input.now);
  const inPeriod = (iso: string) => {
    const d = bogotaDay(iso);
    return d >= period.from && d <= period.to;
  };

  let income = new Decimal(0);
  let spent = new Decimal(0);
  for (const t of input.txs) {
    if (t.status !== 'success' || !inPeriod(t.at) || t.id.startsWith(input.agentOpPrefix)) continue;
    if (t.direction === 'in' && t.amount.currency === 'USDT') income = income.plus(toDecimal(t.amount.amount));
    if (t.direction === 'out' && t.amount.currency === 'COLt' && t.type !== 'swap') spent = spent.plus(toDecimal(t.amount.amount));
  }

  let convertedUsdt = new Decimal(0);
  let convertedCop = new Decimal(0);
  const saved = new Map<string, { amount: Decimal; currency: 'COLt' | 'USDT' }>();
  const bills: Summary['bills'] = [];
  for (const { proposal: p, operation: op } of input.log) {
    if (!op || op.status !== 'success' || !inPeriod(op.updatedAt)) continue;
    if (p.action === 'convert' && p.amount.currency === 'USDT' && p.to?.currency === 'COLt') {
      convertedUsdt = convertedUsdt.plus(toDecimal(p.amount.amount));
      if (p.inputs.copEquivalent) convertedCop = convertedCop.plus(toDecimal(p.inputs.copEquivalent));
    }
    for (const e of p.envelopes ?? []) {
      const prev = saved.get(e.envelopeId) ?? { amount: new Decimal(0), currency: e.amount.currency };
      saved.set(e.envelopeId, { amount: prev.amount.plus(toDecimal(e.amount.amount)), currency: prev.currency });
    }
    if (p.ruleType === 'bill_reminder') bills.push({ name: p.inputs.bill ?? 'Pago', amount: p.amount.amount });
  }

  return {
    period,
    incomeUsdt: toAmountText(income),
    convertedUsdt: toAmountText(convertedUsdt),
    convertedCop: toAmountText(convertedCop),
    savedByEnvelope: [...saved].map(([envelopeId, v]) => ({ envelopeId, amount: toAmountText(v.amount), currency: v.currency })),
    bills,
    spentCop: toAmountText(spent),
    balances: input.balances,
  };
}
