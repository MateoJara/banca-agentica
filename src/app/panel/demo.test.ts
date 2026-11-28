import { beforeEach, describe, expect, it } from 'vitest';
import {
  advanceClock,
  DEMO_START,
  getClock,
  getDemoSnapshot,
  resetDemo,
  simulateTransaction,
} from './demo';

describe('panel de demo (H-50)', () => {
  beforeEach(async () => {
    await resetDemo();
  });

  it('arranca a la hora de inicio de la demo', async () => {
    expect(Date.parse(await getClock())).toBe(Date.parse(DEMO_START));
  });

  it('adelanta el reloj 4 horas', async () => {
    await advanceClock(4);
    expect(Date.parse(await getClock()) - Date.parse(DEMO_START)).toBe(4 * 3600_000);
  });

  it('rechaza horas inválidas', async () => {
    await expect(advanceClock(0)).rejects.toThrow();
    await expect(advanceClock(-1)).rejects.toThrow();
    await expect(advanceClock(100)).rejects.toThrow();
  });

  it('simula un gasto como movimiento de salida con monto decimal', async () => {
    const [ev] = await simulateTransaction({ kind: 'expense', amount: '45000', description: 'Almuerzo' });
    expect(ev.kind).toBe('expense_detected');
    const snap = await getDemoSnapshot();
    expect(snap.transactions[0]).toMatchObject({
      direction: 'out',
      description: 'Almuerzo',
      amount: { amount: '45000.00', currency: 'COLt' },
    });
  });

  it('rechaza montos inválidos', async () => {
    for (const amount of ['', 'abc', '-5', '0', '1e5', '10.999', '45.000,50']) {
      await expect(simulateTransaction({ kind: 'expense', amount })).rejects.toThrow();
    }
  });

  it('Reiniciar vuelve a los datos de Laura en menos de 3 s', async () => {
    const inicial = await getDemoSnapshot();
    await simulateTransaction({ kind: 'income', amount: '200000' });
    await advanceClock(6);

    const t0 = performance.now();
    await resetDemo();
    const despues = await getDemoSnapshot();
    expect(performance.now() - t0).toBeLessThan(3000);

    expect(despues).toEqual(inicial);
    expect(despues.events).toHaveLength(0);
  });
});
