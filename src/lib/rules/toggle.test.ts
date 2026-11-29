// Interruptores de /reglas: prender y apagar reglas (los topes no se apagan).
import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import { getRules, resetRules, setRuleActive } from './store';

const active = (type: string) => getRules(FRANCISCO_ID).find((r) => r.type === type)?.active;

beforeEach(() => resetRules());

describe('interruptores de reglas', () => {
  it('apaga y vuelve a prender el redondeo', () => {
    const before = active('round_up');
    expect(setRuleActive(FRANCISCO_ID, 'round_up', false)).toEqual({ ok: true });
    expect(active('round_up')).toBe(false);
    setRuleActive(FRANCISCO_ID, 'round_up', true);
    expect(active('round_up')).toBe(true);
    resetRules();
    expect(active('round_up')).toBe(before);
  });

  it('los topes siempre quedan prendidos', () => {
    expect(setRuleActive(FRANCISCO_ID, 'daily_cap', false)).toEqual({ ok: false, error: 'Esa regla no se puede apagar.' });
    expect(active('daily_cap')).toBe(true);
  });

  it('apagar una regla no toca sus números', () => {
    const params = getRules(FRANCISCO_ID).find((r) => r.type === 'fx_alert')?.params;
    setRuleActive(FRANCISCO_ID, 'fx_alert', false);
    expect(getRules(FRANCISCO_ID).find((r) => r.type === 'fx_alert')?.params).toEqual(params);
  });
});
