// Fechas de calendario en Bogotá (UTC-5): los topes del día y del mes se cuentan en hora de Francisco.
import { describe, expect, it } from 'vitest';
import { bogotaDay, bogotaMonth } from './bogota';

describe('bogotaDay', () => {
  it('a las 11:59 p.m. de Bogotá sigue siendo el mismo día aunque en UTC ya sea el siguiente', () => {
    expect(bogotaDay('2026-11-28T23:59:59-05:00')).toBe('2026-11-28');
    expect(bogotaDay('2026-11-29T04:59:59Z')).toBe('2026-11-28');
  });
  it('a la medianoche de Bogotá cambia el día', () => {
    expect(bogotaDay('2026-11-29T00:00:00-05:00')).toBe('2026-11-29');
    expect(bogotaDay('2026-11-29T05:00:00Z')).toBe('2026-11-29');
  });
  it('la misma hora en otra zona da el día de Bogotá', () => {
    expect(bogotaDay('2026-11-29T02:00:00+01:00')).toBe('2026-11-28');
  });
});

describe('bogotaMonth', () => {
  it('fin de mes y fin de año en hora de Bogotá', () => {
    expect(bogotaMonth('2026-11-30T23:30:00-05:00')).toBe('2026-11');
    expect(bogotaMonth('2026-12-01T03:00:00Z')).toBe('2026-11');
    expect(bogotaMonth('2027-01-01T04:59:00Z')).toBe('2026-12');
    expect(bogotaMonth('2027-01-01T00:00:00-05:00')).toBe('2027-01');
  });
});
