// D15 Resumen quincenal: periodos y qué cuenta (las cuentas completas están en src/e2e/guion.test.ts).
import { describe, expect, it } from 'vitest';
import { buildSummary, isSummaryDay, periodOf } from './summary';

describe('quincenas', () => {
  it('del 1 al 15 y del 16 al último día del mes, en hora Bogotá', () => {
    expect(periodOf('2026-11-10T12:00:00-05:00')).toEqual({ key: '2026-11-q1', from: '2026-11-01', to: '2026-11-15' });
    expect(periodOf('2026-11-28T12:00:00-05:00')).toEqual({ key: '2026-11-q2', from: '2026-11-16', to: '2026-11-30' });
    expect(periodOf('2027-02-20T12:00:00-05:00').to).toBe('2027-02-28');
    // 15 nov a las 11 p.m. en Bogotá ya es 16 en UTC, pero sigue siendo la primera quincena
    expect(periodOf('2026-11-16T04:00:00Z').key).toBe('2026-11-q1');
  });

  it('el resumen sale solo el 15 y el último día del mes', () => {
    expect(isSummaryDay('2026-11-15T09:00:00-05:00')).toBe(true);
    expect(isSummaryDay('2026-11-30T09:00:00-05:00')).toBe(true);
    expect(isSummaryDay('2026-11-29T09:00:00-05:00')).toBe(false);
  });
});

describe('buildSummary', () => {
  it('no cuenta las operaciones del agente como gastos ni lo que es de otra quincena', () => {
    const s = buildSummary({
      now: '2026-11-28T12:00:00-05:00',
      log: [],
      balances: [],
      agentOpPrefix: 'op-',
      txs: [
        { id: 'sim-1', type: 'transfer', direction: 'out', amount: { amount: '50000.00', currency: 'COLt' }, status: 'success', at: '2026-11-20T10:00:00-05:00' },
        { id: 'op-1', type: 'transfer', direction: 'out', amount: { amount: '89900.00', currency: 'COLt' }, status: 'success', at: '2026-11-20T10:00:00-05:00' },
        { id: 'sim-2', type: 'transfer', direction: 'out', amount: { amount: '70000.00', currency: 'COLt' }, status: 'success', at: '2026-11-10T10:00:00-05:00' },
        { id: 'sim-3', type: 'transfer', direction: 'in', amount: { amount: '1800.00', currency: 'USDT' }, status: 'success', at: '2026-11-28T10:00:00-05:00' },
      ],
    });
    expect(s.spentCop).toBe('50000.00');
    expect(s.incomeUsdt).toBe('1800.00');
  });
});
