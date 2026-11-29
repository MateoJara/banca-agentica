// "¿Cuándo llego a mi meta?": meses y mes de llegada según el % de ahorro del pago.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addMonths, goalEta, MAX_MONTHS } from './goal-eta';

const NOW = '2026-11-28T09:00:00-05:00'; // reloj de la demo (seed)
const laura = { target: '5000.00', balance: '100.00', income: '1800.00', now: NOW };

describe('goalEta con los números de Laura', () => {
  it('con 20 %: USD 360 al mes, 14 meses, enero de 2028', () => {
    expect(goalEta({ ...laura, savePercent: '20' })).toEqual({
      perMonth: '360.00',
      missing: '4900.00',
      months: 14,
      arrives: '2028-01',
    });
  });

  it('con 30 %: USD 540 al mes, 10 meses, septiembre de 2027', () => {
    expect(goalEta({ ...laura, savePercent: '30' })).toMatchObject({ perMonth: '540.00', months: 10, arrives: '2027-09' });
  });

  it('el porcentaje con decimales aparta centavos hacia abajo', () => {
    // 1.999,99 × 12,5 % = 249,99875 → 249,99
    expect(goalEta({ ...laura, income: '1999.99', savePercent: '12.5' })?.perMonth).toBe('249.99');
  });

  it('si lo que falta cabe justo, no suma un mes de más', () => {
    expect(goalEta({ ...laura, balance: '1400.00', savePercent: '20' })).toMatchObject({ months: 10, arrives: '2027-09' });
  });
});

describe('goalEta sin estimación', () => {
  it.each([
    ['% en 0', { savePercent: '0' }],
    ['% en 100', { savePercent: '100' }],
    ['meta cumplida', { balance: '5000.00', savePercent: '20' }],
    ['meta pasada', { balance: '6000.00', savePercent: '20' }],
    ['% mal escrito', { savePercent: 'mucho' }],
    ['% con coma (llega ya normalizado)', { savePercent: '12,5' }],
    ['sin pago', { income: '0', savePercent: '20' }],
    ['fecha inválida', { savePercent: '20', now: 'ayer' }],
    ['más de 50 años', { income: '1.00', savePercent: '1' }],
  ])('%s → null', (_name, patch) => {
    expect(goalEta({ ...laura, ...{ savePercent: '20' }, ...patch })).toBeNull();
  });
});

describe('addMonths', () => {
  it.each([
    ['2026-11', 0, '2026-11'],
    ['2026-11', 1, '2026-12'],
    ['2026-11', 2, '2027-01'],
    ['2026-11', 14, '2028-01'],
    ['2026-01', 12, '2027-01'],
  ])('%s + %i = %s', (from, n, to) => {
    expect(addMonths(from, n)).toBe(to);
  });
});

describe('goalEta, propiedades', () => {
  const pct = fc.integer({ min: 1, max: 99 });
  const cents = (min: number, max: number) => fc.integer({ min, max }).map((c) => (c / 100).toFixed(2));

  it('ahorrar más nunca hace llegar más tarde', () => {
    fc.assert(
      fc.property(pct, pct, cents(1, 10_000_000), cents(100, 1_000_000), (a, b, target, income) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const base = { target, balance: '0', income, now: NOW };
        const slow = goalEta({ ...base, savePercent: String(lo) });
        const fast = goalEta({ ...base, savePercent: String(hi) });
        if (slow && fast) expect(fast.months).toBeLessThanOrEqual(slow.months);
        if (slow) expect(fast).not.toBeNull(); // si llega con menos %, con más también
      }),
    );
  });

  it('los meses alcanzan para la meta y uno menos no', () => {
    fc.assert(
      fc.property(pct, cents(1, 10_000_000), cents(100, 1_000_000), (p, target, income) => {
        const eta = goalEta({ target, balance: '0', income, savePercent: String(p), now: NOW });
        if (!eta) return;
        const per = Number(eta.perMonth);
        expect(eta.months).toBeGreaterThanOrEqual(1);
        expect(eta.months).toBeLessThanOrEqual(MAX_MONTHS);
        expect(per * eta.months).toBeGreaterThanOrEqual(Number(target) - 1e-6);
        expect(per * (eta.months - 1)).toBeLessThan(Number(target));
      }),
    );
  });
});
