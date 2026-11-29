import { describe, expect, it } from 'vitest';
import type { Operation, Proposal, Rule } from '@/contratos';
import type { LogEntry } from './bitacora';
import { annualRate, capsUsage, describeEvent, remaining, ruleViews } from './overview';

const rules: Rule[] = [
  { id: 'a', userId: 'francisco', type: 'daily_cap', params: { amount: '1000000' }, active: true },
  { id: 'b', userId: 'francisco', type: 'monthly_cap', params: { amount: '5000000' }, active: true },
  { id: 'c', userId: 'francisco', type: 'idle_balance', params: { cushion: '300000', idleHours: '4', percent: '50' }, active: true },
  { id: 'd', userId: 'francisco', type: 'round_up', params: { multiple: '10000', batchAt: '20:00' }, active: false },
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

describe('describeEvent', () => {
  const at = (iso: string) => `[${iso.slice(11, 16)}]`;
  it('una línea por tipo de evento del vigía, con la plata en formato colombiano', () => {
    expect(describeEvent({ kind: 'expense_detected', txId: 't', amount: { amount: '45000.00', currency: 'COLt' }, at: '2026-11-28T10:00:00-05:00' }, at)).toBe(
      'Gasto de $45.000 · [10:00]',
    );
    expect(describeEvent({ kind: 'income_detected', txId: 't', amount: { amount: '1800.00', currency: 'USDT' }, at: '2026-11-28T11:00:00-05:00' }, at)).toBe(
      'Ingreso de 1.800,00 USDT · [11:00]',
    );
    expect(describeEvent({ kind: 'idle_balance', available: { amount: '1450000.00', currency: 'COLt' }, idleSince: '2026-11-28T08:30:00-05:00' }, at)).toBe(
      'Saldo quieto: $1.450.000 sin movimiento desde [08:30]',
    );
    expect(describeEvent({ kind: 'fx_rate', copPerUsdt: '4200.00', avg30d: '3950.00', at: '2026-11-28T12:00:00-05:00' }, at)).toBe(
      'Dólar a $4.200 (promedio $3.950) · [12:00]',
    );
    expect(describeEvent({ kind: 'round_up_batch', at: '2026-11-28T20:00:00-05:00' }, at)).toBe('Lote de redondeo del día · [20:00]');
  });
});

describe('normalizeAmountInput (montos del simulador)', () => {
  it('pesos con punto de miles, como antes', async () => {
    const { normalizeAmountInput } = await import('./overview');
    expect(normalizeAmountInput('45.000')).toBe('45000');
    expect(normalizeAmountInput('1.200.000')).toBe('1200000');
    expect(normalizeAmountInput('1.200.000,50')).toBe('1200000.50');
    expect(normalizeAmountInput('$ 280000')).toBe('280000');
  });
  it('dólares con decimales, con punto o con coma', async () => {
    const { normalizeAmountInput } = await import('./overview');
    expect(normalizeAmountInput('10.50')).toBe('10.50');
    expect(normalizeAmountInput('10,50')).toBe('10.50');
    expect(normalizeAmountInput('10.5')).toBe('10.5');
    expect(normalizeAmountInput('1.800')).toBe('1800');
    expect(normalizeAmountInput('1,800.25')).toBe('1800.25');
  });
});

describe('totalInCop (saldo total en Belo)', () => {
  it('suma los pesos y los dólares a la tasa del momento', async () => {
    const { totalInCop } = await import('./overview');
    expect(
      totalInCop(
        [
          { currency: 'COLt', available: '1450000.00' },
          { currency: 'USDT', available: '220.50' },
        ],
        '4000',
      ),
    ).toBe('2332000.00');
    expect(totalInCop([{ currency: 'COLt', available: '1450000.00' }], '4000')).toBe('1450000.00');
  });
});
