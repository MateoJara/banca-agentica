import { describe, expect, it } from 'vitest';
import { bellLabel } from './bell-label';

describe('texto de la campana', () => {
  it('sin el dato (chat, /aprobar, inicio) no dice que no hay ninguna', () => {
    expect(bellLabel(undefined)).toBe('Ver propuestas');
  });
  it('singular, plural y cero', () => {
    expect(bellLabel(1)).toBe('1 propuesta espera tu respuesta');
    expect(bellLabel(3)).toBe('3 propuestas esperan tu respuesta');
    expect(bellLabel(0)).toBe('Sin propuestas pendientes');
  });
});
