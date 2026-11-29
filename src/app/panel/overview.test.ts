import { describe, expect, it } from 'vitest';
import type { Operation, Proposal, Rule } from '@/contratos';
import type { LogEntry } from './bitacora';
import { annualRate, capsUsage, remaining, ruleViews } from './overview';

const rules: Rule[] = [
  { id: 'a', userId: 'laura', type: 'daily_cap', params: { amount: '1000000' }, active: true },
  { id: 'b', userId: 'laura', type: 'monthly_cap', params: { amount: '5000000' }, active: true },
  { id: 'c', userId: 'laura', type: 'idle_balance', params: { cushion: '300000', idleHours: '4', percent: '50' }, active: true },
  { id: 'd', userId: 'laura', type: 'round_up', params: { multiple: '10000', batchAt: '20:00' }, active: false },
];

const entry = (amount: string, status: Operation['status'], action: Proposal['action'] = 'convert'): LogEntry => ({
  proposal: { id: `p${amount}${status}`, action, amount: { amount, currency: 'COLt' } } as Proposal,
  operation: { status, updatedAt: '2026-11-28T10:00:00-05:00' } as Operation,
});

const NOW = '2026-11-28T14:00:00-05:00';
const cop = (a: string) => `$${a}`;

describe('capsUsage', () => {
  it('suma lo aprobado y lo que espera aprobación; ignora vencidas y sobres virtuales', () => {
    const log = [
      entry('200000.00', 'success'),
      entry('50000.00', 'awaiting_approval'),
      entry('900000.00', 'expired'),
      entry('300000.00', 'success', 'envelope_only'),
    ];
    const { daily, monthly } = capsUsage(rules, log, NOW);
    expect(daily).toEqual({ limit: '1000000', used: '250000.00', percent: 25 });
    expect(monthly.percent).toBe(5);
  });

  it('sin operaciones, 0% y con los topes por defecto si no hay reglas', () => {
    const { daily, monthly } = capsUsage([], [], NOW);
    expect(daily).toMatchObject({ limit: '1000000', percent: 0 });
    expect(monthly).toMatchObject({ limit: '5000000', percent: 0 });
  });

  it('el porcentaje no pasa de 100', () => {
    expect(capsUsage(rules, [entry('2000000.00', 'success')], NOW).daily.percent).toBe(100);
  });
});

describe('remaining y annualRate', () => {
  it('faltan 2.070.000 de 3.000.000 con 930.000', () => {
    expect(remaining('3000000.00', '930000.00')).toBe('2070000.00');
  });
  it('nunca es negativo', () => {
    expect(remaining('100.00', '500.00')).toBe('0.00');
  });
  it('0.14 es 14% E.A.', () => {
    expect(annualRate('0.14')).toBe('14% E.A.');
    expect(annualRate('0.105')).toBe('10,5% E.A.');
  });
});

describe('ruleViews', () => {
  it('solo reglas activas que se leen; los topes no salen aquí', () => {
    const views = ruleViews(rules, cop);
    expect(views).toHaveLength(1);
    expect(views[0].title).toBe('Saldo ocioso: 50% tras 4 h sin movimiento');
    expect(views[0].chips).toEqual(['Colchón $300000']);
  });
});
