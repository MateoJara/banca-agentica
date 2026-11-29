// Datos del panel que no estaban listos: cuánto de los topes ya se usó, a qué porcentaje va cada meta
// y cómo se leen las reglas. Solo lectura; no mueve nada. Los topes se calculan igual que el
// orquestador (lo aprobado y lo que está en camino cuenta; los sobres virtuales no).
import Decimal from 'decimal.js';
import type { Money, OpStatus, Rule, WatchEvent } from '@/contratos';
import { formatMoney } from '@/lib/format';
import { capLimitsFromRules, copValue, sumMoved, type MovedItem } from '@/lib/engine/caps';
import { toDecimal } from '@/lib/engine/money';
import type { LogEntry } from './bitacora';

const COUNTS_AGAINST_CAPS: readonly OpStatus[] = ['awaiting_approval', 'pending', 'success'];

export type CapUsage = { limit: string; used: string; percent: number };

export function capsUsage(rules: readonly Rule[], log: readonly LogEntry[], now: string): { daily: CapUsage; monthly: CapUsage } {
  const limits = capLimitsFromRules(rules);
  const items: MovedItem[] = [];
  for (const { proposal, operation } of log) {
    if (!operation || !COUNTS_AGAINST_CAPS.includes(operation.status) || proposal.action === 'envelope_only') continue;
    // En pesos: una conversión desde dólares (reparto del pago, alerta del dólar) cuenta por su
    // equivalente, igual que en el orquestador (D15, copValue). Antes se ignoraba y la barra marcaba de menos.
    const value = copValue(proposal);
    if (value) items.push({ amount: { amount: value.toFixed(2), currency: 'COLt' }, at: operation.updatedAt });
  }
  const moved = sumMoved(items, now);
  const usage = (limit: string, used: string): CapUsage => {
    const l = toDecimal(limit);
    const percent = l.lte(0) ? 0 : Decimal.min(100, toDecimal(used).div(l).times(100)).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    return { limit, used, percent };
  };
  return { daily: usage(limits.daily, moved.today), monthly: usage(limits.monthly, moved.month) };
}

/** Cuánto falta para la meta, en pesos, nunca negativo. */
export function remaining(target: string, saved: string): string {
  return Decimal.max(0, toDecimal(target).minus(toDecimal(saved))).toFixed(2);
}

/** "0.14" → "14% E.A." (tasa anual efectiva que muestra Belo). */
export function annualRate(rate: string): string {
  return `${new Decimal(rate).times(100).toDecimalPlaces(2).toString().replace('.', ',')}% E.A.`;
}

export type RuleView = { id: string; title: string; detail: string; chips: string[] };

/** Texto de cada regla activa que se puede leer en el panel (los topes salen en su propia tarjeta). */
export function ruleViews(rules: readonly Rule[], cop: (amount: string) => string): RuleView[] {
  const views: RuleView[] = [];
  for (const r of rules) {
    if (!r.active) continue;
    if (r.type === 'idle_balance') {
      views.push({
        id: r.id,
        title: `Saldo ocioso: ${r.params.percent}% tras ${r.params.idleHours} h sin movimiento`,
        detail: `Si el saldo queda quieto ${r.params.idleHours} horas, el agente propone apartar el ${r.params.percent}% de lo que sobra sobre tu colchón. Tú lo apruebas en Belo.`,
        chips: [`Colchón ${cop(r.params.cushion)}`],
      });
    } else if (r.type === 'round_up') {
      views.push({
        id: r.id,
        title: `Redondeo a ${cop(r.params.multiple)}`,
        detail: `Cada pago se redondea al siguiente múltiplo y la diferencia va a un sobre virtual. Se propone en un lote al día, a las ${r.params.batchAt}.`,
        chips: ['Sobre virtual'],
      });
    } else if (r.type === 'payday') {
      views.push({
        id: r.id,
        title: `Quincena: apartar el ${r.params.percent}% de cada ingreso`,
        detail: 'Cuando llega un ingreso, el agente propone apartar ese porcentaje.',
        chips: [],
      });
    }
  }
  return views;
}

/** Una línea por evento del vigía, para "Lo que detectó el vigía". `at` formatea la hora. */
export function describeEvent(e: WatchEvent, at: (iso: string) => string): string {
  const money = (m: Money) => formatMoney(m);
  switch (e.kind) {
    case 'expense_detected':
      return `Gasto de ${money(e.amount)} · ${at(e.at)}`;
    case 'income_detected':
      return `Ingreso de ${money(e.amount)} · ${at(e.at)}`;
    case 'idle_balance':
      return `Saldo quieto: ${money(e.available)} sin movimiento desde ${at(e.idleSince)}`;
    case 'fx_rate':
      return `Dólar a ${money({ amount: e.copPerUsdt, currency: 'COLt' })} (promedio ${money({ amount: e.avg30d, currency: 'COLt' })}) · ${at(e.at)}`;
    case 'round_up_batch':
      return `Lote de redondeo del día · ${at(e.at)}`;
  }
}

/**
 * Monto escrito a mano en el panel: "45.000", "1.800", "10.50", "10,50", "1.200.000,50", "$ 280000".
 * Si hay punto y coma, el último es el decimal. Si hay un solo tipo de separador, cuenta como miles
 * cuando se repite o cuando le siguen exactamente tres dígitos; si no, es el decimal. Antes se borraban
 * todos los puntos y "10.50" dólares se leía como 1.050.
 */
export function normalizeAmountInput(raw: string): string {
  const s = raw.trim().replace(/[\s$]/g, '');
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = Math.max(lastDot, lastComma);
    return s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1);
  }
  const sep = lastDot >= 0 ? '.' : lastComma >= 0 ? ',' : null;
  if (!sep) return s;
  const parts = s.split(sep);
  const thousands = parts.length > 2 || parts[1].length === 3;
  return thousands ? parts.join('') : `${parts[0]}.${parts[1]}`;
}

/** Saldo total en Belo en pesos: los pesos más los dólares a la tasa del momento. */
export function totalInCop(balances: readonly { currency: string; available: string }[], copPerUsdt: string): string {
  const total = balances.reduce((acc, b) => {
    const v = toDecimal(b.available);
    return acc.plus(b.currency === 'USDT' ? v.times(toDecimal(copPerUsdt)) : v);
  }, new Decimal(0));
  return total.toDecimalPlaces(2, Decimal.ROUND_DOWN).toFixed(2);
}
