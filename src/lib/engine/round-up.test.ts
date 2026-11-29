// Casos de H-11 (docs/DOCUMENTO-MAESTRO.md, sección 5) y bordes del redondeo.
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { evaluateRoundUpBatch, roundUpIdemKey, roundUpOf, type Expense, type RoundUpInput } from './round-up';

const rule: Rule = {
  id: 'rule-round',
  userId: 'francisco',
  type: 'round_up',
  params: { multiple: '10000', batchAt: '20:00' },
  active: true,
};

const NOW = '2026-11-28T20:00:00-05:00';
const expense = (id: string, amount: string, at = '2026-11-28T12:00:00-05:00'): Expense => ({
  id,
  amount: { amount, currency: 'COLt' },
  at,
});

function input(overrides: Partial<RoundUpInput> = {}): RoundUpInput {
  return {
    userId: 'francisco',
    rule,
    expenses: [expense('g1', '23400.00'), expense('g2', '8200.00'), expense('g3', '47000.00')],
    balance: { amount: '1450000.00', currency: 'COLt' },
    now: NOW,
    existingIdemKeys: new Set(),
    ...overrides,
  };
}

describe('H-11 redondeo en lote', () => {
  it('tres gastos y un solo mensaje', () => {
    const p = evaluateRoundUpBatch(input())!;
    expect(p.amount).toEqual({ amount: '11400.00', currency: 'COLt' });
    expect(p.calculation).toBe('$6.600 + $1.800 + $3.000 = $11.400 (redondeo a $10.000 de 3 gastos)');
    // D12: sobre virtual en COLt, la plata no se mueve
    expect(p.action).toBe('envelope_only');
    expect(p.to).toBeUndefined();
    expect(p.balanceAfter.amount).toBe('1450000.00');
    expect(p.ruleType).toBe('round_up');
    expect(p.idemKey).toBe('francisco:round_up:2026-11-28');
    expect(p.inputs).toMatchObject({ expenses: '3', expenseIds: 'g1,g2,g3' });
  });

  it('gasto exacto no suma', () => {
    expect(roundUpOf(new Decimal('50000'), new Decimal('10000')).toFixed()).toBe('0');
    expect(evaluateRoundUpBatch(input({ expenses: [expense('g1', '50000.00')] }))).toBeNull();
  });

  it('los gastos exactos no aparecen en el cálculo', () => {
    const p = evaluateRoundUpBatch(input({ expenses: [expense('g1', '50000.00'), expense('g2', '8200.00')] }))!;
    expect(p.calculation).toBe('$1.800 = $1.800 (redondeo a $10.000 de 1 gasto)');
  });

  it('antes de la hora del lote no propone', () => {
    expect(evaluateRoundUpBatch(input({ now: '2026-11-28T19:59:00-05:00' }))).toBeNull();
  });

  it('solo cuenta los gastos de hoy en Bogotá', () => {
    const p = evaluateRoundUpBatch(
      input({ expenses: [expense('ayer', '23400.00', '2026-11-27T21:00:00-05:00'), expense('hoy', '8200.00')] }),
    )!;
    expect(p.amount.amount).toBe('1800.00');
  });

  it('una sola propuesta por día', () => {
    const existing = new Set([roundUpIdemKey('francisco', NOW)]);
    expect(evaluateRoundUpBatch(input({ existingIdemKeys: existing }))).toBeNull();
  });

  it('sin gastos, regla inactiva o sin saldo no propone', () => {
    expect(evaluateRoundUpBatch(input({ expenses: [] }))).toBeNull();
    expect(evaluateRoundUpBatch(input({ rule: { ...rule, active: false } }))).toBeNull();
    expect(evaluateRoundUpBatch(input({ balance: { amount: '5000.00', currency: 'COLt' } }))).toBeNull();
  });

  it('centavos: redondea al múltiplo y suma exacto', () => {
    const p = evaluateRoundUpBatch(input({ expenses: [expense('g1', '23400.50')] }))!;
    expect(p.amount.amount).toBe('6599.50');
  });

  it('rechaza parámetros inválidos', () => {
    const bad = (params: Record<string, string>) => input({ rule: { ...rule, params } });
    expect(() => evaluateRoundUpBatch(bad({ multiple: '10.000', batchAt: '20:00' }))).toThrow();
    expect(() => evaluateRoundUpBatch(bad({ multiple: '0', batchAt: '20:00' }))).toThrow();
    expect(() => evaluateRoundUpBatch(bad({ multiple: '10000', batchAt: '8pm' }))).toThrow();
  });
});
