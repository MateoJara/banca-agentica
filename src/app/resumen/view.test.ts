import { describe, expect, it } from 'vitest';
import { axis, budgetUse, countUpValue, daysLeftInMonth, shortDate, weekTick } from './view';

describe('pantalla /resumen', () => {
  it('el eje llega a un número redondo que cubre el máximo', () => {
    expect(axis(3_312_200)).toEqual({ top: 4_000_000, ticks: [0, 1_000_000, 2_000_000, 3_000_000, 4_000_000] });
    expect(axis(8_380_500).top).toBe(10_000_000);
    expect(axis(0)).toEqual({ top: 1, ticks: [0] });
  });

  it('la cifra que cuenta empieza en 0, frena al final y termina exacta', () => {
    expect(countUpValue(1000, 0)).toBe(0);
    expect(countUpValue(1000, 0.5)).toBeGreaterThan(500); // ease-out: va más rápido al principio
    expect(countUpValue(1000, 1)).toBe(1000);
    expect(countUpValue(1000, 1.4)).toBe(1000);
  });

  it('días que le quedan al mes, contando hoy', () => {
    expect(daysLeftInMonth('2026-11-29')).toBe(2);
    expect(daysLeftInMonth('2026-02-01')).toBe(28);
    expect(daysLeftInMonth('2026-12-31')).toBe(1);
  });

  it('uso del presupuesto', () => {
    expect(budgetUse(3_225_000, 3_000_000)).toEqual({ pct: 107.5, over: true, left: -225_000 });
    expect(budgetUse(1_500_000, 3_000_000)).toEqual({ pct: 50, over: false, left: 1_500_000 });
    expect(budgetUse(10, 0).pct).toBe(0);
  });

  it('las semanas solo se rotulan donde empieza un mes', () => {
    expect(weekTick('2025-12-29', '2026-01-04')).toBe('ene');
    expect(weekTick('2026-01-05', '2026-01-11')).toBeUndefined();
    expect(weekTick('2026-06-01', '2026-06-07')).toBe('jun');
    expect(shortDate('2026-11-28T08:30:00-05:00')).toBe('28 nov');
  });
});
