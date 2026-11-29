// Casos de H-23 (docs/DOCUMENTO-MAESTRO.md, sección 5) y bordes de los topes.
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { franciscoSeed } from '@/lib/db/seed-data';
import { applyCaps, capLimitsFromRules, sumMoved } from './caps';
import type { ProposalDraft } from './idle-balance';

const draft: ProposalDraft = {
  userId: 'francisco',
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: { balance: '1200000.00' },
  calculation: '1.200.000 - 300.000 = 900.000 × 50% = 450.000',
  balanceAfter: { amount: '750000.00', currency: 'COLt' },
  idemKey: 'francisco:idle_balance:2026-11-28',
};

const limits = { daily: '1000000', monthly: '5000000' };

describe('H-23 topes', () => {
  it('recorta la propuesta al tope diario y lo dice', () => {
    const p = applyCaps(draft, limits, { today: '800000.00', month: '800000.00' })!;
    expect(p.amount.amount).toBe('200000.00');
    expect(p.balanceAfter.amount).toBe('1000000.00');
    expect(p.calculation).toContain('recortado a 200.000 por el tope diario (quedan 200.000 de 1.000.000)');
    expect(p.inputs).toMatchObject({ originalAmount: '450000.00', cap: 'daily', capRoom: '200000.00' });
  });

  it('si el disponible es 0 no crea propuesta', () => {
    expect(applyCaps(draft, limits, { today: '1000000.00', month: '1000000.00' })).toBeNull();
    expect(applyCaps(draft, limits, { today: '1200000.00', month: '1200000.00' })).toBeNull();
  });

  it('no cambia la propuesta si cabe', () => {
    expect(applyCaps(draft, limits, { today: '0.00', month: '0.00' })).toBe(draft);
    expect(applyCaps(draft, limits, { today: '550000.00', month: '550000.00' })).toBe(draft);
  });

  it('el tope mensual manda cuando es el que más limita', () => {
    const p = applyCaps(draft, limits, { today: '0.00', month: '4900000.00' })!;
    expect(p.amount.amount).toBe('100000.00');
    expect(p.calculation).toContain('por el tope mensual');
  });

  it('una propuesta en USDT no se crea mientras no se pueda comparar con el tope', () => {
    const usdt = { ...draft, amount: { amount: '50.00', currency: 'USDT' as const } };
    expect(applyCaps(usdt, limits, { today: '0.00', month: '0.00' })).toBeNull();
  });

  it('corta centavos del disponible hacia abajo', () => {
    const p = applyCaps(draft, limits, { today: '799999.50', month: '799999.50' })!;
    expect(p.amount.amount).toBe('200000.00');
  });
});

describe('suma de lo movido en hora Bogotá', () => {
  const now = '2026-11-28T16:00:00-05:00';

  it('separa hoy, el mes y otros meses', () => {
    const totals = sumMoved(
      [
        { amount: { amount: '300000.00', currency: 'COLt' }, at: '2026-11-28T09:00:00-05:00' },
        { amount: { amount: '200000.00', currency: 'COLt' }, at: '2026-11-27T22:00:00-05:00' },
        { amount: { amount: '999999.00', currency: 'COLt' }, at: '2026-10-31T12:00:00-05:00' },
        { amount: { amount: '50.00', currency: 'USDT' }, at: '2026-11-28T10:00:00-05:00' },
      ],
      now,
    );
    expect(totals).toEqual({ today: '300000.00', month: '500000.00' });
  });

  it('una hora UTC del día siguiente sigue siendo hoy en Bogotá', () => {
    const totals = sumMoved([{ amount: { amount: '100000.00', currency: 'COLt' }, at: '2026-11-29T03:00:00Z' }], now);
    expect(totals.today).toBe('100000.00');
  });
});

describe('topes desde las reglas', () => {
  const cap = (type: Rule['type'], amount: string, active = true): Rule => ({
    id: type,
    userId: 'francisco',
    type,
    params: { amount },
    active,
  });

  it('lee las reglas de tope del seed de Francisco', () => {
    const rules = franciscoSeed().rules.map((r, i) => ({ ...r, id: `r${i}` }));
    expect(capLimitsFromRules(rules)).toEqual({ daily: '8000000', monthly: '15000000' }); // D15: a la medida de su sueldo
  });

  it('usa los valores por defecto sin reglas', () => {
    expect(capLimitsFromRules([])).toEqual({ daily: '1000000', monthly: '5000000' });
  });

  it('usa las reglas activas e ignora las inactivas', () => {
    expect(capLimitsFromRules([cap('daily_cap', '500000'), cap('monthly_cap', '2000000', false)])).toEqual({
      daily: '500000',
      monthly: '5000000',
    });
  });

  it('rechaza un tope con puntos de miles', () => {
    expect(() => capLimitsFromRules([cap('daily_cap', '1.000.000')])).toThrow();
  });
});
