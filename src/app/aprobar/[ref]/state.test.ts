// El link de aprobación que manda WhatsApp abre en el navegador del celular, que tiene su propio Francisco:
// si la operación no está en esa sesión, se busca en la de WhatsApp (fila "francisco").
import { describe, expect, it, vi } from 'vitest';
import { withApprovalState } from './state';

function setup(where: 'session' | 'whatsapp' | 'none') {
  let current: 'session' | 'whatsapp' = 'session';
  const calls = { session: 0, whatsapp: 0 };
  const deps = {
    session: <T,>(fn: () => Promise<T>) => {
      current = 'session';
      calls.session++;
      return fn();
    },
    whatsapp: <T,>(fn: () => Promise<T>) => {
      current = 'whatsapp';
      calls.whatsapp++;
      return fn();
    },
    has: () => current === where,
  };
  const fn = vi.fn(async () => (current === where ? `encontrada en ${current}` : null));
  return { deps, fn, calls };
}

describe('withApprovalState', () => {
  it('si la operación está en este navegador, no toca el Francisco de WhatsApp', async () => {
    const { deps, fn, calls } = setup('session');
    expect(await withApprovalState('op-1', fn, deps)).toBe('encontrada en session');
    expect(calls.whatsapp).toBe(0);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('el link de WhatsApp abierto en otro navegador encuentra la operación en el Francisco de WhatsApp', async () => {
    const { deps, fn } = setup('whatsapp');
    expect(await withApprovalState('op-1', fn, deps)).toBe('encontrada en whatsapp');
    // En la sesión del navegador no se corre la acción (no aprueba ni cancela nada ahí)
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('si no está en ninguna, la acción corre en la de WhatsApp y responde no encontrada', async () => {
    const { deps, fn, calls } = setup('none');
    expect(await withApprovalState('op-x', fn, deps)).toBeNull();
    expect(calls.whatsapp).toBe(1);
  });
});
