// Lógica del código de 6 dígitos y de la cuenta regresiva de /aprobar, sin React, para poder probarla.

export const CODE_LENGTH = 6;

/** Lo que Laura escribe en una casilla: solo el último dígito; cualquier otra cosa la deja vacía. */
export function typeDigit(raw: string): string {
  return raw.replace(/\D/g, '').slice(-1);
}

/** Código pegado del correo ("123 456", "12-34-56"): seis casillas, vacías si faltan dígitos. null si no hay ninguno. */
export function pasteDigits(text: string): string[] | null {
  const digits = text.replace(/\D/g, '').slice(0, CODE_LENGTH);
  if (!digits) return null;
  return Array.from({ length: CODE_LENGTH }, (_, i) => digits[i] ?? '');
}

/** 905 → "15:05"; 0 o menos → "vencido". */
export function formatCountdown(secondsLeft: number): string {
  if (secondsLeft <= 0) return 'vencido';
  return `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;
}
