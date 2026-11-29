// Texto de la campana de la barra (Shell.tsx).
/** Texto de la campana. Sin `pending` (chat, /aprobar, inicio) no se sabe cuántas hay: no decir que ninguna. */
export function bellLabel(pending?: number): string {
  if (pending === undefined) return 'Ver propuestas';
  if (pending === 0) return 'Sin propuestas pendientes';
  return pending === 1 ? '1 propuesta espera tu respuesta' : `${pending} propuestas esperan tu respuesta`;
}
