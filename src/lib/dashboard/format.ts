// Formato de pesos para el resumen (pantalla, PDF y textos). Sin decimales: es un resumen.
import Decimal from 'decimal.js';

/** "350000.00" → "$350.000"; negativos con signo: "-$12.500". */
export function pesos(amount: string | number): string {
  const d = new Decimal(amount).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const grouped = d.abs().toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${d.isNeg() && !d.isZero() ? '-' : ''}$${grouped}`;
}

/** Cifra corta para ejes y etiquetas: "$1,2 M", "$850 mil", "$900". */
export function pesosShort(amount: string | number): string {
  const d = new Decimal(amount);
  const sign = d.isNeg() && !d.isZero() ? '-' : '';
  const a = d.abs();
  if (a.gte(1_000_000)) return `${sign}$${a.div(1_000_000).toDecimalPlaces(1).toString().replace('.', ',')} M`;
  if (a.gte(1_000)) return `${sign}$${a.div(1_000).toDecimalPlaces(0).toString()} mil`;
  return `${sign}$${a.toDecimalPlaces(0).toString()}`;
}

/** 12.5 → "12,5%" */
export const percent = (n: number) => `${n.toString().replace('.', ',')}%`;

/** Paso "bonito" para un eje: 1, 2 o 5 × 10^n, unas 4–5 líneas. */
export function niceStep(max: number): number {
  const raw = max / 4;
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}
