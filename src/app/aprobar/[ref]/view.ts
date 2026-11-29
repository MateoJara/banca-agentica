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

/** Un envío a otra persona no va a ningún sobre: no se muestra la línea "Sobre". */
export function showsEnvelope(p: Pick<Proposal, 'action'>): boolean {
  return p.action !== 'transfer_belotag';
}
