// H-14 COLt vs USDT lado a lado.
import { describe, expect, it } from 'vitest';
import { compareYields } from './yield';

describe('H-14 comparador de rendimiento', () => {
  it('535.700 al 14% en pesos y al 10% en USDT', () => {
    expect(compareYields({ amount: '535700.00', currency: 'COLt' }, { COLt: '0.14', USDT: '0.10' })).toEqual({
      colt: { rate: '0.14', yearly: '74998.00' },
      usdt: { rate: '0.1', yearly: '53570.00' },
      difference: '21428.00',
      higher: 'COLt',
    });
  });

  it('corta centavos hacia abajo y detecta cuando USDT rinde más o igual', () => {
    expect(compareYields({ amount: '100.00', currency: 'COLt' }, { COLt: '0.10', USDT: '0.125' })).toMatchObject({
      colt: { yearly: '10.00' },
      usdt: { yearly: '12.00' },
      higher: 'USDT',
    });
    expect(compareYields({ amount: '100000.00', currency: 'COLt' }, { COLt: '0.1', USDT: '0.10' })!.higher).toBe('equal');
  });

  it('sin las dos tasas, con tasas inválidas o en otra moneda no compara', () => {
    expect(compareYields({ amount: '1000.00', currency: 'COLt' }, { COLt: '0.14' })).toBeNull();
    expect(compareYields({ amount: '1000.00', currency: 'COLt' }, { COLt: '14%', USDT: '0.10' })).toBeNull();
    expect(compareYields({ amount: '10.00', currency: 'USDT' }, { COLt: '0.14', USDT: '0.10' })).toBeNull();
  });
});
