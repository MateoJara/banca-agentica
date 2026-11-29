// Pasa la tarjeta de una respuesta del router al canal sin cambiar las firmas del router (que devuelve
// solo texto). Cada petición tiene su propio espacio (AsyncLocalStorage), así que dos mensajes al
// mismo tiempo no se mezclan. Solo servidor.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { ChatCard } from './cards';

const slot = new AsyncLocalStorage<{ card?: ChatCard }>();

/** Corre `fn` y devuelve, junto con su resultado, la tarjeta que alguien dejó con setReplyCard. */
export async function withReplyCard<T>(fn: () => Promise<T>): Promise<{ result: T; card?: ChatCard }> {
  const state: { card?: ChatCard } = {};
  const result = await slot.run(state, fn);
  return { result, card: state.card };
}

/** Deja la tarjeta de la respuesta en curso. Fuera de withReplyCard no hace nada. */
export function setReplyCard(card: ChatCard): void {
  const state = slot.getStore();
  if (state) state.card = card;
}
