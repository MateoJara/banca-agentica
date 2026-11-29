import { describe, expect, it } from 'vitest';
import { BeloMock } from './mock';
import { FRANCISCO_ID } from './francisco';

describe('BeloMock.getBalances', () => {
  it('trae cada moneda con available como texto decimal y yield.rate', async () => {
    const balances = await new BeloMock().getBalances(FRANCISCO_ID);
    expect(balances.length).toBeGreaterThan(0);
    for (const b of balances) {
      expect(typeof b.available).toBe('string');
      expect(b.available).toMatch(/^\d+\.\d+$/);
      expect(typeof b.yield.rate).toBe('string');
    }
  });

  it('reset vuelve a los datos iniciales aunque se haya modificado la copia', async () => {
    const mock = new BeloMock();
    const copia = await mock.getBalances(FRANCISCO_ID);
    copia[0].available = '0.00';
    expect((await mock.getBalances(FRANCISCO_ID))[0].available).toBe('1450000.00');
    mock.reset();
    expect((await mock.getBalances(FRANCISCO_ID))[0].available).toBe('1450000.00');
  });

  it('rechaza usuarios que no existen', async () => {
    await expect(new BeloMock().getBalances('otro')).rejects.toThrow();
  });
});
