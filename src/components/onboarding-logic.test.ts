import { describe, expect, it } from 'vitest';
import { clampSlide, shouldAutoOpen, SLIDES } from './onboarding-logic';

describe('bienvenida', () => {
  it('sale sola la primera vez en cualquier página', () => {
    expect(shouldAutoOpen('/', '', false)).toBe(true);
    expect(shouldAutoOpen('/chat', '', false)).toBe(true);
    expect(shouldAutoOpen('/reglas', '?x=1', false)).toBe(true);
  });

  it('no se repite si ya la vio', () => {
    expect(shouldAutoOpen('/', '', true)).toBe(false);
  });

  it('nunca estorba en /aprobar ni en modo grabación', () => {
    expect(shouldAutoOpen('/aprobar/abc', '', false)).toBe(false);
    expect(shouldAutoOpen('/panel', '?modo=grabacion', false)).toBe(false);
  });

  it('las flechas no se salen de las tarjetas', () => {
    expect(clampSlide(-1, SLIDES.length)).toBe(0);
    expect(clampSlide(9, SLIDES.length)).toBe(SLIDES.length - 1);
  });

  it('es corta: 4 tarjetas y frases breves', () => {
    expect(SLIDES).toHaveLength(4);
    for (const s of SLIDES) {
      expect(s.title.split(' ').length).toBeLessThanOrEqual(8);
      expect(s.text.split(' ').length).toBeLessThanOrEqual(14);
    }
  });
});
