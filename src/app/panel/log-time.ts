// La hora de cada fila de la bitácora (panel y /historial), sin React para poder probarla.
import { PROPOSAL_TTL_MS } from '@/lib/orchestrator/orchestrator';
import type { LogEntry } from './bitacora';

export const hora = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Una propuesta sin operación no guarda cuándo se respondió: si venció, se dice cuándo venció; si Francisco la
 * rechazó, cuándo se propuso (vencía 15 min después), no la hora de vencimiento como si ya hubiera pasado.
 */
export function when(p: LogEntry['proposal'], op: LogEntry['operation'], waiting: boolean): string {
  if (waiting) return `vence ${hora.format(new Date(p.expiresAt))}`;
  if (op) return `registrada ${hora.format(new Date(op.updatedAt))}`;
  if (p.status === 'expired') return `venció ${hora.format(new Date(p.expiresAt))}`;
  return `propuesta ${hora.format(new Date(Date.parse(p.expiresAt) - PROPOSAL_TTL_MS))}`;
}
