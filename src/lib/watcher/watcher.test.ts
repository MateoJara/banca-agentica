import { beforeEach, describe, expect, it } from 'vitest';
import type { Balance, Tx } from '@/lib/belo';
import { DEFAULT_WATCHER_CONFIG, initialMemory, runWatch } from './watcher';
import { advanceClock, getClock, getDemoSnapshot, resetDemo, simulateTransaction } from './index';

const balances: Balance[] = [{ currency: 'COLt', available: '1450000.00', yield: { rate: '0.14' }, earned: '0' }];
const tx = (id: string, at: string, direction: 'in' | 'out' = 'out'): Tx => ({
  id,
  type: 'transfer',
  direction,
  amount: { amount: '23400.00', currency: 'COLt' },
  status: 'success',
  at,
});
const run = (now: string, txs: Tx[], memory = initialMemory(txs)) =>
  runWatch({ now, transactions: txs, balances, config: DEFAULT_WATCHER_CONFIG }, memory);

describe('runWatch (vigía puro)', () => {
  it('H-03: con el último movimiento hace 1 h, adelantar 4 h emite saldo ocioso una sola vez', () => {
    const txs = [tx('t1', '2026-11-28T10:00:00-05:00')];
    const memory = initialMemory(txs);
    expect(run('2026-11-28T11:00:00-05:00', txs, memory)).toEqual([]);
    const after = run('2026-11-28T15:00:00-05:00', txs, memory);
    expect(after).toEqual([
      { kind: 'idle_balance', available: { amount: '1450000.00', currency: 'COLt' }, idleSince: '2026-11-28T10:00:00-05:00' },
    ]);
    expect(run('2026-11-28T16:00:00-05:00', txs, memory)).toEqual([]);
  });

  it('un movimiento nuevo se reporta una vez y reinicia el conteo de saldo quieto', () => {
    const txs = [tx('t1', '2026-11-28T08:00:00-05:00')];
    const memory = initialMemory(txs);
    expect(run('2026-11-28T13:00:00-05:00', txs, memory).map((e) => e.kind)).toEqual(['idle_balance']);

    txs.push(tx('t2', '2026-11-28T13:30:00-05:00', 'in'));
    expect(run('2026-11-28T13:30:00-05:00', txs, memory)).toEqual([
      { kind: 'income_detected', txId: 't2', amount: { amount: '23400.00', currency: 'COLt' }, at: '2026-11-28T13:30:00-05:00' },
    ]);
    expect(run('2026-11-28T17:30:00-05:00', txs, memory).map((e) => e.kind)).toEqual(['idle_balance']);
  });

  it('las operaciones del agente no cuentan como gastos de Francisco', () => {
    const txs = [tx('t1', '2026-11-28T08:00:00-05:00')];
    const memory = initialMemory(txs);
    txs.push({ ...tx('op-1234', '2026-11-28T09:00:00-05:00'), type: 'swap' });
    expect(run('2026-11-28T09:00:00-05:00', txs, memory)).toEqual([]);
  });

  it('emite el lote de redondeo al pasar las 20:00, una vez por día', () => {
    const txs = [tx('t1', '2026-11-28T19:00:00-05:00')];
    const memory = initialMemory(txs);
    expect(run('2026-11-28T19:59:00-05:00', txs, memory)).toEqual([]);
    expect(run('2026-11-28T20:00:00-05:00', txs, memory)).toEqual([
      { kind: 'round_up_batch', at: '2026-11-28T20:00:00-05:00' },
    ]);
    expect(run('2026-11-28T21:00:00-05:00', txs, memory)).toEqual([]);
  });
});

describe('controles del panel (issue #4)', () => {
  beforeEach(() => resetDemo());

  it('simular un gasto mueve el saldo del mock y lo reporta', async () => {
    const events = await simulateTransaction({ kind: 'expense', amount: '23400', description: 'Almuerzo' });
    expect(events).toMatchObject([{ kind: 'expense_detected', amount: { amount: '23400.00', currency: 'COLt' } }]);
    const snap = await getDemoSnapshot();
    expect(snap.balances.find((b) => b.currency === 'COLt')!.available).toBe('1426600.00');
    expect(snap.transactions[0].description).toBe('Almuerzo');
  });

  it('tres gastos y adelantar 4 h dispara el saldo ocioso (guion de la demo)', async () => {
    for (const amount of ['23400', '8200', '47000']) await simulateTransaction({ kind: 'expense', amount });
    const events = await advanceClock(4);
    expect(events).toEqual([
      expect.objectContaining({ kind: 'idle_balance', available: { amount: '1371400.00', currency: 'COLt' } }),
    ]);
    expect(await getClock()).toBe('2026-11-28T13:00:00-05:00');
  });

  it('reiniciar deja reloj, saldos y eventos como al inicio', async () => {
    await simulateTransaction({ kind: 'income', amount: '500000' });
    await advanceClock(5);
    await resetDemo();
    const snap = await getDemoSnapshot();
    expect(snap.clock).toBe('2026-11-28T09:00:00-05:00');
    expect(snap.balances.find((b) => b.currency === 'COLt')!.available).toBe('1450000.00');
    expect(snap.events).toEqual([]);
  });

  it('rechaza un gasto mayor al saldo y montos inválidos', async () => {
    await expect(simulateTransaction({ kind: 'expense', amount: '9999999' })).rejects.toThrow(/insuficiente/);
    await expect(simulateTransaction({ kind: 'expense', amount: '12,5' })).rejects.toThrow();
    await expect(advanceClock(0)).rejects.toThrow();
  });
});
