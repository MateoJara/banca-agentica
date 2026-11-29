// Casos de H-13 (docs/DOCUMENTO-MAESTRO.md, sección 5): metas con sobres virtuales.
import { describe, expect, it } from 'vitest';
import { creditEnvelope, envelopeFor, goalPercent, goalsProgress, type Envelope } from './goals';

const viaje: Envelope = { id: 'env-viaje', name: 'Viaje', kind: 'goal', target: '3000000.00', balance: '930000.00', currency: 'COLt' };
const redondeo: Envelope = { id: 'env-redondeo', name: 'Redondeo', kind: 'round_up', target: null, balance: '0.00', currency: 'COLt' };

describe('H-13 metas', () => {
  it('progreso de una meta: Viaje va en 31%', () => {
    expect(goalPercent(viaje)).toBe(31);
    expect(goalsProgress([viaje, redondeo])).toEqual([
      { id: 'env-viaje', name: 'Viaje', saved: '930000.00', target: '3000000.00', percent: 31, currency: 'COLt' },
    ]);
  });

  it('redondea hacia abajo y no pasa de 100%', () => {
    expect(goalPercent({ ...viaje, balance: '2999999.00' })).toBe(99);
    expect(goalPercent({ ...viaje, balance: '3500000.00' })).toBe(100);
    expect(goalPercent({ ...viaje, target: '0.00' })).toBe(0);
  });

  it('abona al sobre en la misma moneda', () => {
    expect(creditEnvelope(viaje, { amount: '450000.00', currency: 'COLt' }).balance).toBe('1380000.00');
    expect(() => creditEnvelope(viaje, { amount: '10.00', currency: 'USDT' })).toThrow();
  });

  it('elige el sobre: el de la propuesta, o redondeo, o la primera meta', () => {
    const all = [viaje, redondeo];
    const cop = { amount: '1000.00', currency: 'COLt' as const };
    expect(envelopeFor({ ruleType: 'idle_balance', to: { envelopeId: 'env-redondeo' }, amount: cop }, all)).toBe(redondeo);
    expect(envelopeFor({ ruleType: 'round_up', amount: cop }, all)).toBe(redondeo);
    expect(envelopeFor({ ruleType: 'idle_balance', amount: cop }, all)).toBe(viaje);
    expect(envelopeFor({ ruleType: 'idle_balance', to: { envelopeId: 'no-existe' }, amount: cop }, all)).toBeUndefined();
  });
});
