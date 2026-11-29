// Proyección a 3, 6 y 12 meses del comparador de perfiles.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { compareProfiles } from './compare';
import { HORIZONS, projectSavings } from './projection';

const NOW = '2026-11-28T09:00:00-05:00';
const goal = { target: '5000.00', income: '1800.00', savePercent: '20', now: NOW };

describe('projectSavings', () => {
  it('Francisco hoy: USD 360 de ahorro y 270 de impuestos al mes, desde USD 100', () => {
    expect(projectSavings({ savePerMonth: '360.00', taxPerMonth: '270.00', savedNow: '100.00', goal })).toEqual({
      rows: [
        { months: 3, saved: '1180.00', tax: '810.00' },
        { months: 6, saved: '2260.00', tax: '1620.00' },
        { months: 12, saved: '4420.00', tax: '3240.00' },
      ],
      eta: { perMonth: '360.00', missing: '4900.00', months: 14, arrives: '2028-01' },
    });
  });

  it('si el reparto no se propone, no suma nada y no hay fecha de meta', () => {
    const p = projectSavings({ savePerMonth: '0.00', taxPerMonth: '0.00', savedNow: '100.00', goal });
    expect(p.rows.map((r) => r.saved)).toEqual(['100.00', '100.00', '100.00']);
    expect(p.eta).toBeNull();
  });

  it('sin meta en el sobre, proyecta igual pero sin fecha', () => {
    expect(projectSavings({ savePerMonth: '10.00', taxPerMonth: '0.00', savedNow: '0.00', goal: null }).eta).toBeNull();
  });

  it('lo ahorrado nunca baja con los meses', () => {
    const cents = fc.integer({ min: 0, max: 100_000_000 }).map((c) => (c / 100).toFixed(2));
    fc.assert(
      fc.property(cents, cents, cents, (save, tax, start) => {
        const rows = projectSavings({ savePerMonth: save, taxPerMonth: tax, savedNow: start, goal: null }).rows;
        expect(rows.map((r) => r.months)).toEqual([...HORIZONS]);
        for (let i = 1; i < rows.length; i++) expect(Number(rows[i].saved)).toBeGreaterThanOrEqual(Number(rows[i - 1].saved));
      }),
    );
  });
});

describe('proyección en el comparador (motor real)', () => {
  const byId = Object.fromEntries(compareProfiles().map((r) => [r.profile.id, r.projection]));

  it('Equilibrada (Francisco hoy): USD 4.420 al año y meta en enero de 2028', () => {
    expect(byId.equilibrada.rows.at(-1)).toEqual({ months: 12, saved: '4420.00', tax: '3240.00' });
    expect(byId.equilibrada.eta).toMatchObject({ months: 14, arrives: '2028-01' });
  });

  it('Ahorradora (40 %): USD 8.740 al año y meta en junio de 2027', () => {
    expect(byId.ahorradora.rows.at(-1)?.saved).toBe('8740.00');
    expect(byId.ahorradora.eta).toMatchObject({ months: 7, arrives: '2027-06' });
  });

  it('Cuidadosa: el tope del día frena el reparto, así que no aparta nada', () => {
    expect(byId.cuidadosa.rows.every((r) => r.saved === '100.00')).toBe(true);
    expect(byId.cuidadosa.eta).toBeNull();
  });
});
