// Proyección de rendimiento para el panel. Función pura: no toca la base ni el reloj.
// Es una estimación con la tasa de hoy, no una promesa: el panel siempre la rotula así.
import Decimal from 'decimal.js';
import type { Rule } from '@/contratos';
import { floorToPesos, toAmountText, toDecimal } from './money';

export type YieldProjection = {
  moveAmount: string; // lo que moverían las reglas hoy, "450000.00"
  monthlyYield: string; // rendimiento estimado en un mes con esa plata, "5250.00"
  rate: string; // tasa efectiva anual usada, "0.14"
};

// Con las reglas activas: el % del excedente sobre el colchón, y lo que rendiría en un mes a la tasa
// de hoy (monto × tasa / 12). Devuelve null si no hay regla de saldo ocioso activa o no hay excedente.
export function projectIdleYield(rules: readonly Rule[], coltBalance: string, rate: string): YieldProjection | null {
  const idle = rules.find((r) => r.type === 'idle_balance' && r.active);
  if (!idle) return null;
  const excess = toDecimal(coltBalance).minus(toDecimal(idle.params.cushion));
  if (excess.lte(0)) return null;
  const moved = floorToPesos(excess.times(toDecimal(idle.params.percent)).div(100));
  if (moved.lte(0)) return null;
  const monthly = moved.times(new Decimal(rate)).div(12);
  return { moveAmount: toAmountText(moved), monthlyYield: toAmountText(monthly), rate };
}
