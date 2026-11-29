// El botón flotante del chat no estorba en el chat ni en /aprobar.
import { describe, expect, it } from 'vitest';
import { showChatFab } from './chat-fab';

describe('showChatFab', () => {
  it('se oculta en /chat y en /aprobar/…', () => {
    for (const p of ['/chat', '/chat/', '/aprobar', '/aprobar/op-123']) expect(showChatFab(p)).toBe(false);
  });
  it('se ve en las demás pantallas, aunque empiecen parecido', () => {
    for (const p of ['/', '/panel', '/metas', '/reglas', '/historial', '/perfiles', '/chats-viejos', '/aprobaciones']) {
      expect(showChatFab(p)).toBe(true);
    }
  });
});
