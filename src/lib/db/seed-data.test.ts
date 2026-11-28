import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { lauraSeed } from './seed-data';

describe('datos de Laura', () => {
  it('la meta Viaje va en 31%', () => {
    const viaje = lauraSeed().envelopes.find((e) => e.name === 'Viaje')!;
    const pct = new Decimal(viaje.balance).div(viaje.target!).mul(100).floor();
    expect(pct.toString()).toBe('31');
  });

  it('trae las reglas con los valores por defecto del documento maestro', () => {
    const idle = lauraSeed().rules.find((r) => r.type === 'idle_balance')!;
    expect(idle.params).toEqual({ cushion: '300000', idleHours: '4', percent: '50' });
  });

  it('cada llamada devuelve una copia nueva', () => {
    const a = lauraSeed();
    a.mockBelo.balances[0].available = '0.00';
    expect(lauraSeed().mockBelo.balances[0].available).toBe('1450000.00');
  });
});
