// Saludo y estado del mes en la voz del agente (D25), con la hora de Bogotá del reloj de la demo.
import { pesos } from '@/lib/dashboard/format';
import type { Dashboard } from '@/lib/dashboard/types';

/** "Buenos días" (5 a 11), "Buenas tardes" (12 a 18) o "Buenas noches" según la hora de Bogotá. */
export function greetingFor(iso: string): string {
  const hour = new Date(Date.parse(iso) - 5 * 3_600_000).getUTCHours();
  if (hour >= 5 && hour < 12) return 'Buenos días';
  if (hour >= 12 && hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Una frase sobre el mes: cuánto lleva contra su presupuesto, sin regaños. */
export function monthLine(d: Dashboard): string {
  const m = d.months.at(-1);
  if (!m) return 'Todavía no hay movimientos este año.';
  const left = Number(m.budgetLeft);
  if (left >= 0) return `Este mes llevas ${pesos(m.spent)} de tus ${pesos(m.budget)}: te quedan ${pesos(left)}.`;
  return `Este mes llevas ${pesos(m.spent)}, ${pesos(-left)} más de tus ${pesos(m.budget)}. Aquí ves en qué se fue.`;
}
