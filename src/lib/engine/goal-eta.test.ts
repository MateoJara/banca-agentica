// "¿Cuándo llego a mi meta?": meses y mes de llegada según el % de ahorro del pago.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addMonths, goalEta, goalEtaFromPace, MAX_MONTHS } from './goal-eta';

const NOW = '2026-11-28T09:00:00-05:00'; // reloj de la demo (seed)
const francisco = { target: '5000.00', balance: '100.00', income: '1800.00', now: NOW };

describe('goalEta con los números de Francisco', () => {
  it('con 20 %: USD 360 al mes, 14 meses, enero de 2028', () => {
    expect(goalEta({ ...francisco, savePercent: '20' })).toEqual({
      perMonth: '360.00',
      missing: '4900.00',
      months: 14,
      arrives: '2028-01',
    });
  });

  it('con 30 %: USD 540 al mes, 10 meses, septiembre de 2027', () => {
    expect(goalEta({ ...francisco, savePercent: '30' })).toMatchObject({ perMonth: '540.00', months: 10, arrives: '2027-09' });
  });

  it('el porcentaje con decimales aparta centavos hacia abajo', () => {
    // 1.999,99 × 12,5 % = 249,99875 → 249,99
    expect(goalEta({ ...francisco, income: '1999.99', savePercent: '12.5' })?.perMonth).toBe('249.99');
  });

  it('si lo que falta cabe justo, no suma un mes de más', () => {
    expect(goalEta({ ...francisco, balance: '1400.00', savePercent: '20' })).toMatchObject({ months: 10, arrives: '2027-09' });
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
    expect(goalEta({ ...francisco, ...{ savePercent: '20' }, ...patch })).toBeNull();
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

describe('goalEtaFromPace (metas que se llenan a mano)', () => {
  // Viaje: $3.000.000, lleva $930.000
  const viaje = { target: '3000000.00', balance: '930000.00', now: NOW };

  it('con $200.000 abonados en los últimos 30 días: faltan $2.070.000, 11 meses', () => {
    const r = goalEtaFromPace({ ...viaje, deposits: [{ amount: '150000', at: '2026-11-10T10:00:00-05:00' }, { amount: '50000', at: '2026-11-27T10:00:00-05:00' }] });
    expect(r).toEqual({ perMonth: '200000.00', missing: '2070000.00', months: 11, arrives: '2027-10', windowDays: 30 });
  });

  it('solo cuenta lo que cae dentro de la ventana (ni antes ni en el futuro)', () => {
    const r = goalEtaFromPace({
      ...viaje,
      deposits: [
        { amount: '999999', at: '2026-10-01T10:00:00-05:00' }, // hace más de 30 días
        { amount: '999999', at: '2026-12-01T10:00:00-05:00' }, // después de "ahora"
        { amount: '100000', at: '2026-11-20T10:00:00-05:00' },
      ],
    });
    expect(r?.perMonth).toBe('100000.00');
  });

  it('una ventana de 7 días lleva el ritmo a 30 días', () => {
    const r = goalEtaFromPace({ ...viaje, windowDays: 7, deposits: [{ amount: '70000', at: '2026-11-25T10:00:00-05:00' }] });
    expect(r).toMatchObject({ perMonth: '300000.00', months: 7, windowDays: 7 });
  });

  it.each([
    ['sin abonos', { deposits: [] }],
    ['meta cumplida', { balance: '3000000.00', deposits: [{ amount: '1000', at: '2026-11-27T10:00:00-05:00' }] }],
    ['abono mal escrito o negativo', { deposits: [{ amount: 'x', at: '2026-11-27T10:00:00-05:00' }, { amount: '-500000', at: '2026-11-27T10:00:00-05:00' }] }],
    ['abono con fecha inválida', { deposits: [{ amount: '500000', at: 'ayer' }] }],
    ['más de 50 años', { deposits: [{ amount: '1', at: '2026-11-27T10:00:00-05:00' }] }],
    ['fecha de ahora inválida', { now: 'hoy', deposits: [{ amount: '1000', at: '2026-11-27T10:00:00-05:00' }] }],
  ])('%s → null', (_name, patch) => {
    expect(goalEtaFromPace({ ...viaje, ...patch } as Parameters<typeof goalEtaFromPace>[0])).toBeNull();
  });
});
