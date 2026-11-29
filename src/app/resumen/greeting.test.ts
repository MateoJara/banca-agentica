import { describe, expect, it } from 'vitest';
import { franciscoHistory2026 } from '@/lib/dashboard/history';
import { buildDashboard } from '@/lib/dashboard/summary';
import { greetingFor, monthLine } from './greeting';

const UNTIL = '2026-11-28T00:00:00-05:00';
const d = (budget: string) =>
  buildDashboard(franciscoHistory2026(UNTIL), { year: 2026, now: '2026-11-29T10:00:00-05:00', budget, savedByAgent: '0', exampleUntil: UNTIL });

describe('saludo del resumen', () => {
  it('según la hora de Bogotá, no la del servidor', () => {
    expect(greetingFor('2026-11-29T09:00:00-05:00')).toBe('Buenos días');
    expect(greetingFor('2026-11-29T13:30:00-05:00')).toBe('Buenas tardes');
    expect(greetingFor('2026-11-29T21:00:00-05:00')).toBe('Buenas noches');
    expect(greetingFor('2026-11-29T03:00:00Z')).toBe('Buenas noches'); // 10 p.m. del 28 en Bogotá
  });

  it('el mes contra el presupuesto, sin regaños', () => {
    expect(monthLine(d('5000000'))).toMatch(/^Este mes llevas \$[\d.]+ de tus \$5\.000\.000: te quedan \$[\d.]+\.$/);
    expect(monthLine(d('1000000'))).toMatch(/^Este mes llevas \$[\d.]+, \$[\d.]+ más de tus \$1\.000\.000\. Aquí ves en qué se fue\.$/);
  });
});
