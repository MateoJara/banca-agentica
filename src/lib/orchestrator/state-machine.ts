// Máquina de estados de propuestas y operaciones. Solo se avanza; cualquier otra transición se ignora.
import { ALLOWED_TRANSITIONS, type OpStatus } from '@/contratos';

export function canTransition(from: OpStatus, to: OpStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

// Devuelve el estado siguiente si la transición es válida; si no, el actual (p. ej. un `pending`
// tardío sobre `success` no cambia nada)
export function transition(from: OpStatus, to: OpStatus): OpStatus {
  return canTransition(from, to) ? to : from;
}
