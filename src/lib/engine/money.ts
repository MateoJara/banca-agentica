// Ayudas de dinero del motor. Todo monto entra y sale como string decimal; por dentro es Decimal.
// Nunca se usa number para plata.
import Decimal from 'decimal.js';

// Acepta "1200000", "1200000.5" o "1200000.50". Sin signo, sin separadores de miles.
const DECIMAL_TEXT = /^\d+(\.\d+)?$/;

export function isDecimalText(value: string): boolean {
  return DECIMAL_TEXT.test(value);
}

// Monto de plata: máximo dos decimales. Así "300.000" (con punto de miles) se rechaza en vez de
// leerse como 300 pesos.
const MONEY_TEXT = /^\d+(\.\d{1,2})?$/;

export function isMoneyText(value: string): boolean {
  return MONEY_TEXT.test(value);
}

export function toDecimal(value: string): Decimal {
  if (!isDecimalText(value)) {
    throw new Error(`Monto inválido: "${value}"`);
  }
  return new Decimal(value);
}

// Forma de transporte: siempre dos decimales, "450000.00"
export function toAmountText(value: Decimal): string {
  return value.toFixed(2, Decimal.ROUND_DOWN);
}

// Corta a pesos enteros hacia abajo: el agente nunca propone más de lo que hay
export function floorToPesos(value: Decimal): Decimal {
  return value.toDecimalPlaces(0, Decimal.ROUND_DOWN);
}

// Formato colombiano para textos: 1.200.000 o 1.200.000,5
export function formatCop(value: Decimal): string {
  const [intPart, fracPart] = value.toFixed().split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return fracPart ? `${grouped},${fracPart}` : grouped;
}

// "50" -> "50%", "12.5" -> "12,5%"
export function formatPercent(value: Decimal): string {
  return `${value.toFixed().replace('.', ',')}%`;
}
