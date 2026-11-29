// Cuándo avisar que la aprobación está por vencer (/aprobar, P2). Funciones puras para la cuenta regresiva.

/** Desde cuántos segundos la cuenta se pone en rojo. */
export const WARN_AT_SECONDS = 120;

export type CountdownStage = 'normal' | 'warn' | 'expired';

export function countdownStage(secondsLeft: number): CountdownStage {
  if (secondsLeft <= 0) return 'expired';
  return secondsLeft <= WARN_AT_SECONDS ? 'warn' : 'normal';
}

/**
 * Lo que se le anuncia al lector de pantalla, solo al cruzar cada umbral (2 min, 1 min y al vencer),
 * para no leer la hora cada segundo. null si en este segundo no hay nada que anunciar.
 */
export function countdownAnnouncement(previous: number, current: number): string | null {
  const crossed = (mark: number) => previous > mark && current <= mark;
  if (crossed(0)) return 'Se acabó el tiempo para aprobar.';
  if (crossed(60)) return 'Queda 1 minuto para aprobar.';
  if (crossed(WARN_AT_SECONDS)) return 'Quedan 2 minutos para aprobar.';
  return null;
}
