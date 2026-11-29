import { beforeEach, describe, expect, it } from 'vitest';
import { validateParams } from './schema';
import { getRules, resetRules, RuleError, saveRule, saveRules, watcherConfigFromRules } from './store';

beforeEach(() => resetRules());

describe('validateParams', () => {
  it('acepta los valores del seed', () => {
    expect(validateParams('idle_balance', { cushion: '300000', idleHours: '4', percent: '50' }).ok).toBe(true);
    expect(validateParams('round_up', { multiple: '10000', batchAt: '20:00' }).ok).toBe(true);
  });
  it('rechaza puntos de miles, porcentajes fuera de rango y horas mal escritas', () => {
    expect(validateParams('idle_balance', { cushion: '300.000', idleHours: '4', percent: '50' }).ok).toBe(false);
    expect(validateParams('idle_balance', { cushion: '0', idleHours: '4', percent: '101' }).ok).toBe(false);
    expect(validateParams('idle_balance', { cushion: '0', idleHours: '0', percent: '50' }).ok).toBe(false);
    expect(validateParams('round_up', { multiple: '10000', batchAt: '25:00' }).ok).toBe(false);
    expect(validateParams('round_up', { multiple: '500', batchAt: '20:00' }).ok).toBe(false);
  });
  it('el mensaje de error es legible', () => {
    const r = validateParams('daily_cap', { amount: '12abc' });
    expect(r).toMatchObject({ ok: false });
    expect(r.ok ? '' : r.error).toContain('tope diario');
  });
});

describe('RulesStore', () => {
  it('arranca con las reglas del seed', () => {
    const rules = getRules('laura');
    expect(rules.map((r) => r.type)).toEqual(['idle_balance', 'round_up', 'daily_cap', 'monthly_cap']);
    expect(rules[0].id).toBe('seed-rule-0');
    expect(getRules('otra')).toEqual([]);
  });

  it('guarda el colchón nuevo y lo devuelve en copias independientes', () => {
    saveRule('laura', 'idle_balance', { params: { cushion: '400000' } });
    const idle = getRules('laura').find((r) => r.type === 'idle_balance')!;
    expect(idle.params).toEqual({ cushion: '400000', idleHours: '4', percent: '50' });
    idle.params.cushion = '1';
    expect(getRules('laura')[0].params.cushion).toBe('400000');
  });

  it('un valor inválido no cambia nada', () => {
    expect(() => saveRule('laura', 'idle_balance', { params: { percent: '150' } })).toThrow(RuleError);
    expect(getRules('laura')[0].params.percent).toBe('50');
  });

  it('el tope diario no puede pasar del mensual, ni al revés', () => {
    expect(() => saveRule('laura', 'daily_cap', { params: { amount: '6000000' } })).toThrow(/mensual/);
    expect(() => saveRule('laura', 'monthly_cap', { params: { amount: '500000' } })).toThrow(/mensual/);
  });

  it('pausar una regla la deja inactiva sin tocar sus parámetros', () => {
    saveRule('laura', 'round_up', { active: false });
    const r = getRules('laura').find((x) => x.type === 'round_up')!;
    expect(r.active).toBe(false);
    expect(r.params.multiple).toBe('10000');
  });

  it('no deja editar reglas que no son de la lista', () => {
    expect(() => saveRule('laura', 'payday', { active: false })).toThrow(RuleError);
  });

  it('reiniciar vuelve al seed', () => {
    saveRule('laura', 'idle_balance', { params: { cushion: '999999' } });
    resetRules();
    expect(getRules('laura')[0].params.cushion).toBe('300000');
  });

  it('el vigía toma horas y hora del lote de las reglas activas', () => {
    saveRule('laura', 'idle_balance', { params: { idleHours: '2' } });
    saveRule('laura', 'round_up', { params: { batchAt: '21:30' } });
    expect(watcherConfigFromRules('laura')).toEqual({ idleHours: '2', batchAt: '21:30' });
    saveRule('laura', 'round_up', { active: false });
    expect(watcherConfigFromRules('laura').batchAt).toBeUndefined();
  });
});

describe('saveRules (atómico)', () => {
  it('sube los dos topes a la vez aunque uno solo no cabría', () => {
    saveRules('laura', [
      { type: 'daily_cap', change: { params: { amount: '6000000' } } },
      { type: 'monthly_cap', change: { params: { amount: '9000000' } } },
    ]);
    const caps = getRules('laura').filter((r) => r.type.endsWith('_cap'));
    expect(caps.map((c) => c.params.amount)).toEqual(['6000000', '9000000']);
  });
  it('si un cambio falla no se guarda ninguno', () => {
    expect(() =>
      saveRules('laura', [
        { type: 'idle_balance', change: { params: { cushion: '500000' } } },
        { type: 'round_up', change: { params: { batchAt: '99:99' } } },
      ]),
    ).toThrow(RuleError);
    expect(getRules('laura')[0].params.cushion).toBe('300000');
  });
});
