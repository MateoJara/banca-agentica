import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { franciscoSeed } from './seed-data';

describe('datos de Francisco', () => {
  it('la meta Viaje va en 31%', () => {
    const viaje = franciscoSeed().envelopes.find((e) => e.name === 'Viaje')!;
    const pct = new Decimal(viaje.balance).div(viaje.target!).mul(100).floor();
    expect(pct.toString()).toBe('31');
  });

  it('trae las reglas con los valores por defecto del documento maestro', () => {
    const idle = franciscoSeed().rules.find((r) => r.type === 'idle_balance')!;
    expect(idle.params).toEqual({ cushion: '300000', idleHours: '4', percent: '50' });
  });

  it('cada llamada devuelve una copia nueva', () => {
    const a = franciscoSeed();
    a.mockBelo.balances[0].available = '0.00';
    expect(franciscoSeed().mockBelo.balances[0].available).toBe('1450000.00');
  });
});
