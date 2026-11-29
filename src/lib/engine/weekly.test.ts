import { describe, expect, it } from 'vitest';
import { suggestedWeekly } from './goals';

describe('suggestedWeekly', () => {
  const NOW = '2026-11-28T10:00:00-05:00';
  it('lo que falta dividido en las semanas que quedan, redondeado hacia arriba', () => {
    // faltan 2.070.000; del 28 nov 10:00 al 6 feb 23:59 hay 10,08 semanas → 205.289,3 → 205.290
    const goal = { target: '3000000.00', balance: '930000.00', deadline: '2027-02-06' };
    expect(suggestedWeekly(goal, NOW)).toBe('205290.00');
  });
  it('sin fecha, con fecha pasada o ya cumplida no sugiere nada', () => {
    expect(suggestedWeekly({ target: '3000000.00', balance: '0.00' }, NOW)).toBeNull();
    expect(suggestedWeekly({ target: '3000000.00', balance: '0.00', deadline: '2026-11-01' }, NOW)).toBeNull();
    expect(suggestedWeekly({ target: '1000.00', balance: '1000.00', deadline: '2027-01-01' }, NOW)).toBeNull();
  });
  it('si queda menos de una semana, sugiere todo lo que falta', () => {
    expect(suggestedWeekly({ target: '100000.00', balance: '40000.00', deadline: '2026-11-30' }, NOW)).toBe('60000.00');
  });
});
