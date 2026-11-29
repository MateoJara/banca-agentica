// Bienvenida para quien entra por primera vez: 4 tarjetas con lo que más pesa para el jurado (reparto del
// pago, avisos a tiempo, control humano y reglas claras con su porqué). Aquí va la lógica sin React, para
// probarla sin navegador. La pantalla está en Onboarding.tsx.

// Si cambia el contenido de forma importante, subir la versión para que se vuelva a mostrar
export const ONBOARDING_KEY = 'banca-onboarding-v1';
// Evento para abrirla de nuevo desde el botón "¿Cómo funciona?"
export const ONBOARDING_OPEN_EVENT = 'banca:abrir-bienvenida';

/**
 * ¿Se abre sola en esta página? Solo la primera vez, y nunca donde estorba: en /aprobar (la persona viene a
 * escribir un código), en modo grabación (sale en el video) ni en la API.
 */
export function shouldAutoOpen(path: string, search: string, seen: boolean): boolean {
  if (seen) return false;
  if (path.startsWith('/aprobar') || path.startsWith('/api')) return false;
  if (new URLSearchParams(search).get('modo') === 'grabacion') return false;
  return true;
}

/** Siguiente tarjeta dentro de los límites (las flechas y el deslizar usan esto). */
export function clampSlide(index: number, total: number): number {
  return Math.min(Math.max(index, 0), total - 1);
}

export type SlideKey = 'reparte' | 'avisa' | 'control' | 'reglas';

export type Slide = { key: SlideKey; eyebrow: string; title: string; text: string };

// Poco texto: un título que se lee de un vistazo y una línea que lo aterriza. La animación cuenta el resto.
export const SLIDES: Slide[] = [
  {
    key: 'reparte',
    eyebrow: 'Tu pago',
    title: 'Te pagan en dólares. Belita lo reparte.',
    text: 'Impuestos y ahorro se quedan en dólares; a pesos pasa solo lo del mes.',
  },
  {
    key: 'avisa',
    eyebrow: 'A tiempo',
    title: 'Te escribe cuando importa.',
    text: 'Dólar alto, pagos que vencen y tu quincena, por WhatsApp.',
  },
  {
    key: 'control',
    eyebrow: 'Tú mandas',
    title: 'Nada se mueve sin tu sí.',
    text: 'Cada operación se aprueba en Belo con link y código, dentro de tus topes.',
  },
  {
    key: 'reglas',
    eyebrow: 'Sin letra chiquita',
    title: 'Tus reglas, y el porqué de cada peso.',
    text: 'Ves la regla y la cuenta; la IA nunca pone cifras.',
  },
];
