// Cuentas del resumen, como las hojas de Resumen.xlsx: por mes, por semana, ingresos por fuente y
// presupuesto del mes. Función pura con decimal.js: recibe movimientos en pesos y devuelve totales.
import Decimal from 'decimal.js';
import { bogotaDay } from '@/lib/engine/bogota';
import { categorize, DEFAULT_CATEGORIES, INCOME_SOURCES, incomeSource, type Category, type SourceId } from './categories';
import type { ByCategory, BySource, Dashboard, DashTx, IncomeRow, MonthRow, Share, WeekRow } from './types';

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY_MS = 86_400_000;

const zeroSources = (): Record<SourceId, Decimal> =>
  Object.fromEntries(INCOME_SOURCES.map((s) => [s.id, new Decimal(0)])) as Record<SourceId, Decimal>;
const text = (d: Decimal) => d.toFixed(2);
const asText = <K extends string>(r: Record<K, Decimal>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, text(v as Decimal)])) as Record<K, string>;
const sum = (r: Record<string, Decimal>) => Object.values(r).reduce((a, b) => a.plus(b), new Decimal(0));

/** Lunes de la semana de un día "2026-03-04" (semanas de lunes a domingo, como en Colombia). */
export function mondayOf(day: string): string {
  const t = Date.parse(`${day}T12:00:00Z`);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // 0 = lunes
  return new Date(t - dow * DAY_MS).toISOString().slice(0, 10);
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

function weekLabel(start: string, end: string): string {
  const [, m1, d1] = start.split('-').map(Number);
  const [, m2, d2] = end.split('-').map(Number);
  return m1 === m2 ? `${d1}–${d2} ${MESES[m1 - 1]}` : `${d1} ${MESES[m1 - 1]}–${d2} ${MESES[m2 - 1]}`;
}

export type DashboardInput = {
  year: number;
  now: string;
  budget: string; // presupuesto del mes en pesos
  savedByAgent: string; // lo que el agente apartó (operaciones aprobadas)
  exampleUntil: string;
  categories?: readonly Category[]; // las de Francisco; sin esto, las de fábrica
  assignments?: Readonly<Record<string, string>>; // movimientos que Francisco movió a mano
};

export function buildDashboard(txs: readonly DashTx[], opts: DashboardInput): Dashboard {
  const today = bogotaDay(opts.now);
  const [, nowMonth] = today.split('-').map(Number);
  const cats = opts.categories ?? DEFAULT_CATEGORIES;
  const catIds = new Set(cats.map((c) => c.id));
  const zeroCategories = (): Record<string, Decimal> => Object.fromEntries(cats.map((c) => [c.id, new Decimal(0)]));
  const inYear = txs.filter((t) => bogotaDay(t.date).startsWith(`${opts.year}-`) && bogotaDay(t.date) <= today);
  type Movement = Dashboard['movements'][number];
  const movements: Movement[] = inYear
    .map((t): Movement => {
      if (t.kind === 'ingreso') return { ...t, source: incomeSource(t.description) };
      const manual = opts.assignments?.[t.id];
      return manual && catIds.has(manual) ? { ...t, category: manual, manual: true } : { ...t, category: categorize(t.description, cats) };
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  // Por mes
  const monthCount = opts.year < Number(today.slice(0, 4)) ? 12 : nowMonth;
  const budget = new Decimal(opts.budget);
  const monthCats = Array.from({ length: monthCount }, zeroCategories);
  const monthSrc = Array.from({ length: monthCount }, zeroSources);
  for (const t of movements) {
    const m = Number(bogotaDay(t.date).slice(5, 7)) - 1;
    if (m >= monthCount) continue;
    if (t.category) monthCats[m][t.category] = monthCats[m][t.category].plus(t.amount);
    if (t.source) monthSrc[m][t.source] = monthSrc[m][t.source].plus(t.amount);
  }
  const months: MonthRow[] = monthCats.map((cats, i) => {
    const spent = sum(cats);
    const income = sum(monthSrc[i]);
    return {
      key: `${opts.year}-${String(i + 1).padStart(2, '0')}`,
      label: MESES[i],
      byCategory: asText(cats) as ByCategory,
      spent: text(spent),
      income: text(income),
      balance: text(income.minus(spent)),
      budget: text(budget),
      budgetLeft: text(budget.minus(spent)),
    };
  });
  const incomeMonths: IncomeRow[] = monthSrc.map((src, i) => ({
    key: months[i].key,
    label: MESES[i],
    bySource: asText(src) as BySource,
    total: text(sum(src)),
  }));

  // Por semana: de la que contiene el 1 de enero hasta la de hoy
  const firstMonday = mondayOf(`${opts.year}-01-01`);
  const lastMonday = mondayOf(today);
  const weekCount = Math.round((Date.parse(lastMonday) - Date.parse(firstMonday)) / (7 * DAY_MS)) + 1;
  const weekCats = Array.from({ length: weekCount }, zeroCategories);
  const weekIncome = Array.from({ length: weekCount }, () => new Decimal(0));
  for (const t of movements) {
    const w = Math.round((Date.parse(mondayOf(bogotaDay(t.date))) - Date.parse(firstMonday)) / (7 * DAY_MS));
    if (w < 0 || w >= weekCount) continue;
    if (t.category) weekCats[w][t.category] = weekCats[w][t.category].plus(t.amount);
    if (t.source) weekIncome[w] = weekIncome[w].plus(t.amount);
  }
  const weeks: WeekRow[] = weekCats.map((cats, i) => {
    const start = addDays(firstMonday, i * 7);
    const end = addDays(start, 6);
    const spent = sum(cats);
    return {
      n: i + 1,
      start,
      end,
      label: weekLabel(start, end),
      byCategory: asText(cats) as ByCategory,
      spent: text(spent),
      income: text(weekIncome[i]),
      savings: text(weekIncome[i].minus(spent)),
    };
  });

  // Totales del año, participación y KPIs
  const catTotals = zeroCategories();
  for (const c of monthCats) for (const id of Object.keys(c)) catTotals[id] = catTotals[id].plus(c[id]);
  const srcTotals = zeroSources();
  for (const s of monthSrc) for (const id of Object.keys(s) as SourceId[]) srcTotals[id] = srcTotals[id].plus(s[id]);
  const spent = sum(catTotals);
  const income = sum(srcTotals);
  const share = (part: Decimal, whole: Decimal) => (whole.gt(0) ? part.div(whole).times(100).toDecimalPlaces(1).toNumber() : 0);
  const categoriesYear: Share[] = cats.map((c) => ({
    id: c.id,
    label: c.label,
    color: c.color,
    total: text(catTotals[c.id]),
    share: share(catTotals[c.id], spent),
  })).sort((a, b) => new Decimal(b.total).cmp(a.total));
  const sourcesYear: Share[] = INCOME_SOURCES.map((s) => ({
    id: s.id,
    label: s.label,
    color: s.color,
    total: text(srcTotals[s.id]),
    share: share(srcTotals[s.id], income),
  })).sort((a, b) => new Decimal(b.total).cmp(a.total));
  const top = categoriesYear[0];

  return {
    year: opts.year,
    now: opts.now,
    months,
    weeks,
    incomeMonths,
    categoriesYear,
    sourcesYear,
    totals: { byCategory: asText(catTotals) as ByCategory, bySource: asText(srcTotals) as BySource },
    kpis: {
      income: text(income),
      spent: text(spent),
      balance: text(income.minus(spent)),
      savingsRate: share(income.minus(spent), income),
      topCategory: top && new Decimal(top.total).gt(0) ? { label: top.label, total: top.total } : null,
      avgMonthlySpend: text(monthCount > 0 ? spent.div(monthCount).toDecimalPlaces(0) : new Decimal(0)),
      savedByAgent: text(new Decimal(opts.savedByAgent)),
      monthsOverBudget: months.filter((m) => new Decimal(m.budgetLeft).lt(0)).length,
    },
    budget: text(budget),
    movements,
    exampleUntil: opts.exampleUntil,
    categories: cats.map((c) => ({ ...c, keywords: [...c.keywords] })),
  };
}
