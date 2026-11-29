// #21 y #22: los sobres nunca muestran más plata de la que hay en Belo.
import { describe, expect, it } from 'vitest';
import { coverEnvelopes, goalsProgress, setAsideByCurrency, type Envelope } from './goals';

const viaje: Envelope = { id: 'env-viaje', name: 'Viaje', kind: 'goal', target: '3000000.00', balance: '930000.00', currency: 'COLt' };
const ahorro: Envelope = { id: 'env-ahorro', name: 'Ahorro', kind: 'goal', target: '5000.00', balance: '460.00', currency: 'USDT' };
const impuestos: Envelope = { id: 'env-impuestos', name: 'Impuestos', kind: 'general', target: null, balance: '270.00', currency: 'USDT' };
const sobres = [viaje, impuestos, ahorro];

describe('sobres contra el saldo (#21)', () => {
  it('con saldo de sobra, cada sobre queda completo', () => {
    const c = coverEnvelopes(sobres, [
      { currency: 'COLt', available: '4405000.00' },
      { currency: 'USDT', available: '1170.50' },
    ]);
    expect(c.get('env-viaje')).toEqual({ covered: '930000.00', short: '0.00' });
    expect(c.get('env-ahorro')).toEqual({ covered: '460.00', short: '0.00' });
  });

  it('después de un gasto grande, la meta no muestra plata que no está', () => {
    const goals = goalsProgress(sobres, [
      { currency: 'COLt', available: '250000.00' },
      { currency: 'USDT', available: '1170.50' },
    ]);
    const v = goals.find((g) => g.id === 'env-viaje')!;
    expect(v).toMatchObject({ saved: '250000.00', short: '680000.00', percent: 8 });
  });

  it('en dólares, el saldo cubre los sobres en el orden en que se crearon', () => {
    const c = coverEnvelopes(sobres, [{ currency: 'USDT', available: '500.00' }]);
    expect(c.get('env-impuestos')).toEqual({ covered: '270.00', short: '0.00' });
    expect(c.get('env-ahorro')).toEqual({ covered: '230.00', short: '230.00' });
  });

  it('sin saldos se comporta como antes (lo guardado tal cual)', () => {
    expect(goalsProgress(sobres).find((g) => g.id === 'env-viaje')).toMatchObject({ saved: '930000.00', percent: 31 });
    expect(goalsProgress(sobres)[0]).not.toHaveProperty('short');
  });
});

describe('lo apartado por moneda (#22)', () => {
  it('suma los sobres de cada moneda sin pasar del saldo', () => {
    expect(
      setAsideByCurrency(sobres, [
        { currency: 'COLt', available: '4405000.00' },
        { currency: 'USDT', available: '1170.50' },
      ]),
    ).toEqual([
      { amount: '930000.00', currency: 'COLt' },
      { amount: '730.00', currency: 'USDT' },
    ]);
    expect(setAsideByCurrency(sobres, [{ currency: 'COLt', available: '250000.00' }])).toEqual([
      { amount: '250000.00', currency: 'COLt' },
    ]);
  });
});
