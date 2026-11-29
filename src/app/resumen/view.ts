// Lógica de la pantalla /resumen, aparte del JSX para poder probarla.
import { MESES } from '@/lib/dashboard/summary';
import { niceStep } from '@/lib/dashboard/format';

/** Tope del eje y sus líneas: de 0 al primer múltiplo "bonito" que cubre el máximo. */
export function axis(max: number): { top: number; ticks: number[] } {
  if (!(max > 0)) return { top: 1, ticks: [0] };
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return { top, ticks };
}

export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** Valor que muestra una cifra que cuenta hacia arriba en el instante t (0 a 1). */
export function countUpValue(target: number, t: number): number {
  if (t >= 1) return target;
  return target * easeOutCubic(Math.max(0, t));
}

/** Días que le quedan al mes contando hoy ("2026-11-29" → 2). */
export function daysLeftInMonth(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - d + 1;
}

/** Cuánto del presupuesto se usó: porcentaje (sin tope, para decir "112%") y si se pasó. */
export function budgetUse(spent: number, budget: number): { pct: number; over: boolean; left: number } {
  const pct = budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0;
  return { pct, over: spent > budget, left: budget - spent };
}

/** Rótulo de una semana en la gráfica: el mes, solo en la semana donde empieza ese mes. */
export function weekTick(start: string, end: string): string | undefined {
  const endDay = Number(end.slice(8, 10));
  const startMonth = start.slice(5, 7);
  const endMonth = end.slice(5, 7);
  if (startMonth !== endMonth || endDay <= 7) return MESES[Number(endMonth) - 1];
  return undefined;
}

/** "2026-11-28T…" → "28 nov" */
export function shortDate(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`;
}

export const TABS = [
  { id: 'mensual', label: 'Mensual' },
  { id: 'semanal', label: 'Semanal' },
  { id: 'ingresos', label: 'Ingresos' },
  { id: 'presupuesto', label: 'Presupuesto' },
] as const;
export type TabId = (typeof TABS)[number]['id'];
