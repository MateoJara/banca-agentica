// Textos de las alertas de factura (H-41). Sin dependencias del servidor: lo usa también el formulario
// del panel, que corre en el navegador.
import Decimal from 'decimal.js';
import type { Money } from '@/contratos';
import { formatCop } from '@/lib/engine/money';
import type { InvoiceAlert } from './types';

export function money(m: Money): string {
  const d = new Decimal(m.amount);
  return m.currency === 'COLt' ? `$${formatCop(d.toDecimalPlaces(0, Decimal.ROUND_DOWN))}` : `${d.toFixed(2).replace('.', ',')} USDT`;
}

export function describeAlert(a: InvoiceAlert): string {
  switch (a.kind) {
    case 'amount_jump':
      return `Subió ${a.percent.replace('.', ',')}%: la vez pasada pagaste ${money(a.previous)} y ahora piden ${money(a.current)}.`;
    case 'belotag_changed':
      return `Pide pagar a ${a.received}, pero antes le pagaste a ${a.expected}. Confírmalo con quien cobra antes de pagar.`;
    case 'missing_belotag':
      return 'No dice a qué belotag pagar.';
    case 'multiple_belotags':
      return `Nombra más de un belotag (${a.found.join(', ')}). No voy a elegir uno por ti.`;
    case 'new_issuer':
      return 'Es la primera factura de este emisor: no tengo con qué compararla.';
  }
}

// Alertas que piden revisar antes de pagar (new_issuer es solo informativa)
export function isWarning(a: InvoiceAlert): boolean {
  return a.kind !== 'new_issuer';
}
