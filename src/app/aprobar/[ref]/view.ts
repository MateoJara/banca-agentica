// Textos y cuentas de la pantalla /aprobar, sin React, para poder probarlos.
import type { Proposal } from '@/contratos';

/** "a dólares digitales (USDT)", "a pesos digitales (COLt)" o "a @belotag". */
export function destinationText(p: Pick<Proposal, 'action' | 'to'>): string {
  if (p.action === 'transfer_belotag') return `a ${p.to?.belotag ?? 'otro belotag'}`;
  return `a ${p.to?.currency === 'USDT' ? 'dólares digitales (USDT)' : 'pesos digitales (COLt)'}`;
}

/** Segundos que le quedan a la aprobación con el reloj de la demo. Nunca negativo. */
export function secondsLeft(expiresAt: string, now: string): number {
  const ms = Date.parse(expiresAt) - Date.parse(now);
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
}

/**
 * ¿La plata de esta operación queda marcada en un sobre? Un envío a otra persona no, y un cambio de moneda
 * que pide Laura o que propone la alerta del dólar tampoco: solo cambia de moneda.
 */
export function showsEnvelope(p: Pick<Proposal, 'action'> & Partial<Pick<Proposal, 'ruleType' | 'envelopes'>>): boolean {
  if (p.action === 'transfer_belotag') return false;
  if (p.envelopes?.length) return true;
  if (p.action === 'convert' && (p.ruleType === 'manual_transfer' || p.ruleType === 'fx_alert' || p.ruleType === 'income_split')) {
    return false;
  }
  return true;
}

/** La etiqueta de arriba: qué tipo de operación es. */
export function operationLabel(p: Pick<Proposal, 'action'> & Partial<Pick<Proposal, 'ruleType'>>): string {
  if (p.action === 'transfer_belotag') return p.ruleType === 'bill_reminder' ? 'Pago de un recordatorio' : 'Envío por belotag';
  if (p.action === 'envelope_only') return 'Apartado de ahorro';
  if (p.ruleType === 'income_split') return 'Reparto del pago · conversión';
  if (p.ruleType === 'manual_transfer' || p.ruleType === 'fx_alert') return 'Cambio de moneda';
  return 'Apartado de ahorro · conversión';
}
