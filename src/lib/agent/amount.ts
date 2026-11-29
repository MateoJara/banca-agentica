// Lee montos en pesos como los escribe la gente en Colombia: "280 mil", "280.000", "$280000",
// "280k", "1,3 millones", "un millón", "2 palos". Devuelve un string decimal ("280000.00") o null.
// Nunca pasa por float: todo con Decimal.
import Decimal from 'decimal.js';

const MULTIPLIERS: Record<string, string> = {
  mil: '1000',
  lucas: '1000', // "280 lucas" = 280 mil
  luca: '1000',
  k: '1000',
  millon: '1000000',
  millones: '1000000',
  m: '1000000',
  palo: '1000000',
  palos: '1000000',
};

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Número sin multiplicador: "1.300.000" y "280,000" son miles; "12,5" es decimal. */
function plainNumber(raw: string): Decimal {
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) return new Decimal(raw.replace(/[.,]/g, ''));
  return new Decimal(raw.replace(',', '.'));
}

export function parseAmountCop(text: string): string | null {
  const t = stripAccents(text);

  // "un millón", "medio millón" (sin cifra)
  const words = /\b(un|medio)\s+(millon|palo)\b/.exec(t);

  // cifra con multiplicador opcional: "280 mil", "1,3 millones", "$280.000", "280k"
  const num = /\$?\s*(\d[\d.,]*)\s*(mil|millones|millon|palos|palo|lucas|luca|k|m)?\b/.exec(t);

  if (num && (!words || num.index < words.index)) {
    const raw = num[1].replace(/[.,]$/, '');
    const mult = num[2];
    let value: Decimal;
    try {
      // Con multiplicador, la coma o el punto son decimales: "1,3 millones", "1.5 palos"
      value = mult ? new Decimal(raw.replace(',', '.')).times(MULTIPLIERS[mult]) : plainNumber(raw);
    } catch {
      return null;
    }
    return value.gt(0) ? value.toDecimalPlaces(2, Decimal.ROUND_DOWN).toFixed(2) : null;
  }
  if (words) return words[1] === 'un' ? '1000000.00' : '500000.00';
  return null;
}
