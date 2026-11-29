// Casos de H-10 (docs/DOCUMENTO-MAESTRO.md, sección 5) y bordes del cálculo.
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { evaluateIdleBalance, idleBalanceIdemKey, type IdleBalanceInput } from './idle-balance';

const rule: Rule = {
  id: 'rule-idle',
  userId: 'francisco',
  type: 'idle_balance',
  params: { cushion: '300000', idleHours: '4', percent: '50' },
  active: true,
};

const NOW = '2026-11-28T16:00:00-05:00';
const FOUR_HOURS_AGO = '2026-11-28T12:00:00-05:00';

function input(overrides: Partial<IdleBalanceInput> = {}, amount = '1200000.00'): IdleBalanceInput {
  return {
    userId: 'francisco',
    event: {
      kind: 'idle_balance',
      available: { amount, currency: 'COLt' },
      idleSince: FOUR_HOURS_AGO,
    },
    rule,
    now: NOW,
    existingIdemKeys: new Set(),
    ...overrides,
  };
}

describe('H-10 saldo ocioso con colchón', () => {
  it('propone la mitad del excedente', () => {
    const p = evaluateIdleBalance(input());
    expect(p).not.toBeNull();
    expect(p!.amount).toEqual({ amount: '450000.00', currency: 'COLt' });
    expect(p!.ruleType).toBe('idle_balance');
    expect(p!.balanceAfter).toEqual({ amount: '750000.00', currency: 'COLt' });
    expect(p!.calculation).toBe('$1.200.000 - $300.000 = $900.000 × 50% = $450.000');
    expect(p!.inputs).toMatchObject({
      balance: '1200000.00',
      cushion: '300000.00',
      idleHours: '4',
      elapsedHours: '4',
      percent: '50',
    });
    expect(p!.idemKey).toBe('francisco:idle_balance:2026-11-28');
  });

  it('no propone si no hay excedente', () => {
    expect(evaluateIdleBalance(input({}, '280000.00'))).toBeNull();
  });

  it('no propone si el saldo es exactamente el colchón', () => {
    expect(evaluateIdleBalance(input({}, '300000.00'))).toBeNull();
  });

  it('no duplica propuestas con la misma llave de idempotencia', () => {
    const existing = new Set([idleBalanceIdemKey('francisco', NOW)]);
    expect(evaluateIdleBalance(input({ existingIdemKeys: existing }))).toBeNull();
  });

  it('no propone si el saldo lleva menos de las horas de la regla', () => {
    expect(evaluateIdleBalance(input({ now: '2026-11-28T15:00:00-05:00' }))).toBeNull();
  });

  it('no propone si la regla está inactiva', () => {
    expect(evaluateIdleBalance(input({ rule: { ...rule, active: false } }))).toBeNull();
  });

  it('solo mira el saldo en pesos', () => {
    const usdt = input();
    usdt.event = { ...usdt.event, available: { amount: '1200000.00', currency: 'USDT' } };
    expect(evaluateIdleBalance(usdt)).toBeNull();
  });

  it('corta los centavos hacia abajo y el saldo final cuadra', () => {
    const p = evaluateIdleBalance(input({}, '1200000.50'));
    expect(p!.amount.amount).toBe('450000.00');
    expect(p!.balanceAfter.amount).toBe('750000.50');
  });

  it('rechaza fechas inválidas en vez de saltarse la regla de horas', () => {
    const bad = input();
    bad.event = { ...bad.event, idleSince: '' };
    expect(() => evaluateIdleBalance(bad)).toThrow();
    expect(() => evaluateIdleBalance(input({ now: 'no-es-fecha' }))).toThrow();
  });

  it('rechaza parámetros de regla inválidos', () => {
    const bad = { ...rule, params: { cushion: '300.000', idleHours: '4', percent: '50' } };
    expect(() => evaluateIdleBalance(input({ rule: bad }))).toThrow();
    const over = { ...rule, params: { cushion: '300000', idleHours: '4', percent: '150' } };
    expect(() => evaluateIdleBalance(input({ rule: over }))).toThrow();
  });
});

describe('llave de idempotencia por día en Bogotá', () => {
  it('cambia al pasar la medianoche de Bogotá', () => {
    expect(idleBalanceIdemKey('francisco', '2026-11-28T23:30:00-05:00')).toBe('francisco:idle_balance:2026-11-28');
    expect(idleBalanceIdemKey('francisco', '2026-11-29T00:30:00-05:00')).toBe('francisco:idle_balance:2026-11-29');
  });

  it('usa la hora de Bogotá aunque la fecha venga en UTC', () => {
    expect(idleBalanceIdemKey('francisco', '2026-11-29T03:00:00Z')).toBe('francisco:idle_balance:2026-11-28');
  });
});
