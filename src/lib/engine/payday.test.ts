// H-12 Regla de quincena: casos del cálculo y bordes.
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { evaluatePayday, paydayIdemKey, type PaydayInput } from './payday';

const rule: Rule = { id: 'rule-payday', userId: 'francisco', type: 'payday', params: { percent: '10' }, active: true };

function input(overrides: Partial<PaydayInput> = {}, income = '1800000.00'): PaydayInput {
  return {
    userId: 'francisco',
    rule,
    event: { kind: 'income_detected', txId: 'tx-001', amount: { amount: income, currency: 'COLt' }, at: '2026-11-28T15:00:00-05:00' },
    balance: { amount: '3250000.00', currency: 'COLt' },
    existingIdemKeys: new Set(),
    ...overrides,
  };
}

describe('H-12 quincena', () => {
  it('propone apartar el % del ingreso', () => {
    const p = evaluatePayday(input())!;
    expect(p.amount).toEqual({ amount: '180000.00', currency: 'COLt' });
    expect(p.calculation).toBe('$1.800.000 × 10% = $180.000');
    expect(p.balanceAfter.amount).toBe('3070000.00');
    expect(p.ruleType).toBe('payday');
    expect(p.idemKey).toBe('francisco:payday:tx-001');
    expect(p.inputs).toMatchObject({ income: '1800000.00', incomeTxId: 'tx-001', percent: '10' });
  });

  it('una propuesta por ingreso', () => {
    const existing = new Set([paydayIdemKey('francisco', 'tx-001')]);
    expect(evaluatePayday(input({ existingIdemKeys: existing }))).toBeNull();
    const other = input();
    other.event = { ...other.event, txId: 'tx-002' };
    expect(evaluatePayday({ ...other, existingIdemKeys: existing })).not.toBeNull();
  });

  it('respeta el ingreso mínimo de la regla', () => {
    const withMin = { ...rule, params: { percent: '10', minIncome: '500000' } };
    expect(evaluatePayday(input({ rule: withMin }, '200000.00'))).toBeNull();
    expect(evaluatePayday(input({ rule: withMin }, '500000.00'))!.amount.amount).toBe('50000.00');
  });

  it('corta centavos hacia abajo', () => {
    expect(evaluatePayday(input({}, '123456.78'))!.amount.amount).toBe('12345.00');
  });

  it('no propone con regla inactiva, en otra moneda o sin saldo', () => {
    expect(evaluatePayday(input({ rule: { ...rule, active: false } }))).toBeNull();
    const usdt = input();
    usdt.event = { ...usdt.event, amount: { amount: '100.00', currency: 'USDT' } };
    expect(evaluatePayday(usdt)).toBeNull();
    expect(evaluatePayday(input({ balance: { amount: '100000.00', currency: 'COLt' } }))).toBeNull();
  });

  it('lleva el sobre de la regla si lo tiene', () => {
    const toEnvelope = { ...rule, params: { percent: '10', envelopeId: 'env-viaje' } };
    expect(evaluatePayday(input({ rule: toEnvelope }))!.to).toEqual({ currency: 'USDT', envelopeId: 'env-viaje' });
  });

  it('rechaza parámetros inválidos', () => {
    expect(() => evaluatePayday(input({ rule: { ...rule, params: { percent: '0' } } }))).toThrow();
    expect(() => evaluatePayday(input({ rule: { ...rule, params: { percent: '10', minIncome: '500.000' } } }))).toThrow();
  });
});
