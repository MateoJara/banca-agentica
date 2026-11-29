import { beforeEach, describe, expect, it } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { FRANCISCO_ID } from '@/lib/belo';
import { getOrchestrator } from '@/lib/orchestrator';
import {
  advanceClock,
  DEMO_START,
  getClock,
  getDemoSnapshot,
  resetDemo,
  simulateTransaction,
} from './demo';

const colt = async () =>
  (await getDemoSnapshot()).balances.find((b) => b.currency === 'COLt')!.available;

describe('panel de demo (H-50) sobre el vigía real', () => {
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

  it('un gasto simulado baja el saldo y el vigía lo detecta', async () => {
    const antes = await colt();
    const events = await simulateTransaction({ kind: 'expense', amount: '45000', description: 'Almuerzo' });
    expect(events.map((e) => e.kind)).toContain('expense_detected');
    expect(await colt()).toBe('1405000.00');
    expect(antes).toBe('1450000.00');
    const snap = await getDemoSnapshot();
    expect(snap.transactions[0]).toMatchObject({ direction: 'out', description: 'Almuerzo' });
  });

  it('rechaza montos inválidos', async () => {
    for (const amount of ['', 'abc', '-5', '0', '1e5', '10.999', '45.000,50']) {
      await expect(simulateTransaction({ kind: 'expense', amount })).rejects.toThrow();
    }
  });

  it('guion del video: tres gastos y 4 h disparan el saldo ocioso', async () => {
    for (const amount of ['23400', '8200', '47000']) {
      await simulateTransaction({ kind: 'expense', amount });
    }
    const events = await advanceClock(4);
    const idle = events.find((e) => e.kind === 'idle_balance');
    expect(idle).toMatchObject({ available: { amount: '1371400.00', currency: 'COLt' } });
  });

  it('Reiniciar vuelve a los datos de Francisco en menos de 3 s, sin propuestas', async () => {
    const inicial = await getDemoSnapshot();
    await simulateTransaction({ kind: 'income', amount: '200000' });
    await advanceClock(6);

    const t0 = performance.now();
    await resetDemo();
    const despues = await getDemoSnapshot();
    expect(performance.now() - t0).toBeLessThan(3000);

    expect(despues).toEqual(inicial);
    expect(despues.events).toHaveLength(0);
    expect(getOrchestrator().latestProposal(FRANCISCO_ID)).toBeUndefined();
  });

  it('Reiniciar borra los avisos que el agente le mandó a Francisco', async () => {
    await getNotifier().notify(FRANCISCO_ID, 'Aviso de una demo anterior');
    expect(getNotifier().list(FRANCISCO_ID)).toHaveLength(1);
    await resetDemo();
    expect(getNotifier().list(FRANCISCO_ID)).toHaveLength(0);
  });
});
