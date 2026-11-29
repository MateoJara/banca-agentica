// Reloj simulado de la demo: todo el servidor lee la hora de aquí.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { advance, DEMO_START, MAX_ADVANCE_HOURS, nowIso, resetClock, toBogotaIso } from './clock';

beforeEach(() => resetClock());

describe('toBogotaIso', () => {
  it('escribe la hora de Colombia con offset -05:00 y sin milisegundos', () => {
    expect(toBogotaIso(Date.parse('2026-11-28T14:00:00Z'))).toBe('2026-11-28T09:00:00-05:00');
    expect(toBogotaIso(Date.parse('2026-11-29T04:30:15.999Z'))).toBe('2026-11-28T23:30:15-05:00');
  });
});

describe('advance y resetClock', () => {
  it('arranca en DEMO_START y avanza horas con decimales', () => {
    expect(nowIso()).toBe(DEMO_START);
    expect(advance(0.5)).toBe('2026-11-28T09:30:00-05:00');
    expect(advance(24)).toBe('2026-11-29T09:30:00-05:00');
  });
  it('rechaza 0, negativos, NaN, infinito y más del máximo sin mover el reloj', () => {
    for (const h of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, MAX_ADVANCE_HOURS + 0.01]) {
      expect(() => advance(h)).toThrow(`entre 0 y ${MAX_ADVANCE_HOURS}`);
    }
    expect(nowIso()).toBe(DEMO_START);
    expect(advance(MAX_ADVANCE_HOURS)).toBe('2026-11-30T09:00:00-05:00');
  });
  it('resetClock vuelve al inicio', () => {
    advance(10);
    resetClock();
    expect(nowIso()).toBe(DEMO_START);
  });
});

describe('estado compartido', () => {
  it('la hora viaja entre instancias y un dato inválido vuelve al inicio', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => void advance(4), storage);
    resetClock();
    expect(await withDemoState(async () => nowIso(), storage)).toBe('2026-11-28T13:00:00-05:00');

    const row = storage.rows.get('francisco')!;
    storage.rows.set('francisco', { ...row, data: { ...row.data, clock: 'no es un número' } });
    expect(await withDemoState(async () => nowIso(), storage)).toBe(DEMO_START);
  });
});
