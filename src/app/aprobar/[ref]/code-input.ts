// Lógica del código de 6 dígitos y de la cuenta regresiva de /aprobar, sin React, para poder probarla.

export const CODE_LENGTH = 6;

/** Lo que Francisco escribe en una casilla: solo el último dígito; cualquier otra cosa la deja vacía. */
export function typeDigit(raw: string): string {
  return raw.replace(/\D/g, '').slice(-1);
}

/**
 * Lo que pasa al escribir en la casilla `i`. Si llegan varios dígitos juntos (autocompletar del celular o
 * escribir muy rápido) se reparten desde esa casilla. Devuelve las casillas nuevas y a cuál pasar el foco
 * (null = se queda donde está).
 */
export function typeAt(digits: readonly string[], i: number, raw: string): { digits: string[]; focus: number | null } {
  const all = raw.replace(/\D/g, '');
  if (all.length > 1) {
    const fill = all.slice(0, CODE_LENGTH - i);
    return {
      digits: digits.map((x, j) => (j >= i && j < i + fill.length ? fill[j - i] : x)),
      focus: Math.min(i + fill.length, CODE_LENGTH - 1),
    };
  }
  return {
    digits: digits.map((x, j) => (j === i ? all : x)),
    focus: all && i < CODE_LENGTH - 1 ? i + 1 : null,
  };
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
