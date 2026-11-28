// H-14 Comparador COLt vs USDT: cuánto rendiría en un año el monto apartado si se queda en pesos
// o si pasa a dólares, con las tasas que Belo muestra ese día. Función pura y honesta: no promete
// nada, solo hace la cuenta con la tasa de hoy (las tasas cambian).
import Decimal from 'decimal.js';
import type { Money } from '@/contratos';
import { floorToPesos, isDecimalText, toAmountText, toDecimal } from './money';

export type YieldSide = { rate: string; yearly: string }; // rate "0.14"; yearly en pesos, "75000.00"
export type YieldComparison = {
  colt: YieldSide;
  usdt: YieldSide;
  difference: string; // COLt − USDT en pesos al año (negativo si USDT rinde más)
  higher: 'COLt' | 'USDT' | 'equal';
};

// rates: { COLt: "0.14", USDT: "0.10" } como los da getBalances (yield.rate)
export function compareYields(amount: Money, rates: { COLt?: string; USDT?: string }): YieldComparison | null {
  if (amount.currency !== 'COLt') return null;
  const { COLt, USDT } = rates;
  if (!COLt || !USDT || !isDecimalText(COLt) || !isDecimalText(USDT)) return null;

  const base = toDecimal(amount.amount);
  const coltYearly = floorToPesos(base.times(COLt));
  const usdtYearly = floorToPesos(base.times(USDT));
  const diff = coltYearly.minus(usdtYearly);
  return {
    colt: { rate: new Decimal(COLt).toFixed(), yearly: toAmountText(coltYearly) },
    usdt: { rate: new Decimal(USDT).toFixed(), yearly: toAmountText(usdtYearly) },
    difference: diff.toFixed(2),
    higher: diff.isZero() ? 'equal' : diff.gt(0) ? 'COLt' : 'USDT',
  };
}
