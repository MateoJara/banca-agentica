// H-41 Guardianes de factura: antes de proponer un pago, comparan con lo que Francisco ya pagó.
// - Si el monto sube más de 20% frente a la última factura del mismo emisor.
// - Si pide pagar a un belotag distinto del que se usó antes (posible fraude o cambio de cuenta).
// - Si no trae belotag, o trae varios y no se puede saber a cuál pagar.
// Son reglas fijas con Decimal: la IA no participa.
import Decimal from 'decimal.js';
import type { InvoiceAlert, InvoiceFields, PastInvoice } from './types';

export const MAX_INCREASE_PERCENT = '20';

// "Conexión Hogar" y "CONEXION HOGAR S.A.S." son el mismo emisor
function normalize(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(s\.?a\.?s\.?|s\.?a\.?|ltda\.?)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** La última factura pagada del mismo emisor (por nombre o por belotag). */
export function previousFor(fields: InvoiceFields, history: readonly PastInvoice[]): PastInvoice | undefined {
  const name = normalize(fields.issuer);
  return history
    .filter((h) => normalize(h.issuer) === name || (fields.belotag !== undefined && h.belotag === fields.belotag))
    .sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt))[0];
}

export function checkInvoice(
  fields: InvoiceFields,
  history: readonly PastInvoice[],
  belotagsFound: readonly string[] = fields.belotag ? [fields.belotag] : [],
): InvoiceAlert[] {
  const alerts: InvoiceAlert[] = [];

  if (belotagsFound.length > 1) alerts.push({ kind: 'multiple_belotags', found: [...belotagsFound] });
  else if (!fields.belotag) alerts.push({ kind: 'missing_belotag' });

  const prev = previousFor(fields, history);
  if (!prev) {
    alerts.push({ kind: 'new_issuer' });
    return alerts;
  }

  if (fields.belotag && fields.belotag !== prev.belotag) {
    alerts.push({ kind: 'belotag_changed', expected: prev.belotag, received: fields.belotag });
  }
  // Con varios belotags, avisa también si ninguno es el de siempre
  if (belotagsFound.length > 1 && !belotagsFound.includes(prev.belotag)) {
    alerts.push({ kind: 'belotag_changed', expected: prev.belotag, received: belotagsFound.join(', ') });
  }

  if (prev.amount.currency === fields.amount.currency) {
    const before = new Decimal(prev.amount.amount);
    const now = new Decimal(fields.amount.amount);
    if (before.gt(0)) {
      const increase = now.minus(before).div(before).times(100);
      if (increase.gt(MAX_INCREASE_PERCENT)) {
        alerts.push({
          kind: 'amount_jump',
          previous: prev.amount,
          current: fields.amount,
          percent: increase.toFixed(2, Decimal.ROUND_DOWN),
        });
      }
    }
  }
  return alerts;
}
