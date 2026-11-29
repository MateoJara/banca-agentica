// H-71 Reglas editables: validación, estado compartido por sesión y reinicio al seed.
import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { franciscoSeed } from '@/lib/db/seed-data';
import { currentValues, getRules, resetRules, updateRules } from './store';

function wipeMemory() {
  delete (globalThis as Record<string, unknown>).rulesOverrides;
  delete (globalThis as Record<string, unknown>).rulesHistory;
}

const param = (type: string, key: string) => getRules(FRANCISCO_ID).find((r) => r.type === type)?.params[key];

beforeEach(() => {
  wipeMemory();
  resetRules();
});

describe('H-71 sin cambios son las reglas del seed', () => {
  it('getRules = seed (mismos tipos, activos y parámetros)', () => {
    const seed = franciscoSeed().rules;
    expect(getRules(FRANCISCO_ID).map(({ id: _id, ...r }) => r)).toEqual(seed);
    expect(currentValues(FRANCISCO_ID)).toMatchObject({ cushion: '300000', taxPercent: '15', dailyCap: '8000000' });
  });

  it('otro usuario no tiene reglas', () => {
    expect(getRules('otra')).toEqual([]);
    expect(updateRules('otra', { cushion: '1' })).toMatchObject({ ok: false });
  });
});

describe('H-71 cambios válidos', () => {
  it('colchón con puntos de miles, porcentajes con coma y topes', () => {
    const r = updateRules(FRANCISCO_ID, { cushion: '500.000', savePercent: '22,5', dailyCap: '$ 2.000.000' });
    expect(r).toEqual({ ok: true, changed: ['cushion', 'savePercent', 'dailyCap'] });
    expect(param('idle_balance', 'cushion')).toBe('500000');
    expect(param('income_split', 'savePercent')).toBe('22.5');
    expect(param('daily_cap', 'amount')).toBe('2000000');
  });

  it('no prende ni apaga reglas ni toca lo demás', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    const idle = getRules(FRANCISCO_ID).find((r) => r.type === 'idle_balance')!;
    expect(idle.active).toBe(true); // prendida desde el seed; editar el colchón no la cambia
    expect(idle.params).toMatchObject({ idleHours: '4', percent: '50' });
    expect(param('income_split', 'taxPercent')).toBe('15');
  });

  it('el formulario completo con un solo cambio cuenta solo ese cambio', () => {
    const form = { cushion: '300.000', taxPercent: '15', savePercent: '25', dailyCap: '8.000.000', monthlyCap: '15.000.000' };
    expect(updateRules(FRANCISCO_ID, form)).toEqual({ ok: true, changed: ['savePercent'] });
  });

  it('los campos vacíos no cambian nada', () => {
    expect(updateRules(FRANCISCO_ID, { cushion: '', taxPercent: '  ' })).toEqual({ ok: true, changed: [] });
    expect(param('idle_balance', 'cushion')).toBe('300000');
  });
});

describe('H-71 cambios inválidos no se guardan', () => {
  it.each([
    [{ cushion: '300.000,50' }, 'pesos enteros'],
    [{ taxPercent: '150' }, 'no puede pasar de 100'],
    [{ taxPercent: 'mucho' }, 'porcentaje'],
    [{ taxPercent: '50', savePercent: '50' }, 'menos de 100%'],
    [{ savePercent: '90' }, 'menos de 100%'], // con el 15% de impuestos que ya hay
    [{ dailyCap: '0' }, 'mayor que cero'],
    [{ dailyCap: '20.000.000' }, 'no puede ser mayor que el tope al mes'], // el mes es 15 millones
    [{ convertPercent: '0' }, 'más de 0%'],
  ])('%o', (input, message) => {
    const r = updateRules(FRANCISCO_ID, input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(' ')).toContain(message);
    expect(currentValues(FRANCISCO_ID)).toMatchObject({ cushion: '300000', taxPercent: '15', dailyCap: '8000000' });
  });

  it('un campo que no existe se rechaza', () => {
    expect(updateRules(FRANCISCO_ID, { campoInventado: '1' }).ok).toBe(false);
  });
});

describe('H-71 estado de la demo', () => {
  it('lo que cambió en una instancia se ve en otra de la misma sesión', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => updateRules(FRANCISCO_ID, { cushion: '500000' }), storage);
    wipeMemory();
    expect(await withDemoState(async () => param('idle_balance', 'cushion'), storage)).toBe('500000');
  });

  it('otra sesión (otra fila) no ve los cambios', async () => {
    const mine = memoryStorage();
    const other = memoryStorage();
    await withDemoState(async () => updateRules(FRANCISCO_ID, { cushion: '500000' }), mine);
    wipeMemory();
    expect(await withDemoState(async () => param('idle_balance', 'cushion'), other)).toBe('300000');
  });

  it('reiniciar vuelve al seed y se guarda', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => updateRules(FRANCISCO_ID, { dailyCap: '1000000' }), storage);
    await withDemoState(async () => resetRules(), storage);
    wipeMemory();
    expect(await withDemoState(async () => param('daily_cap', 'amount'), storage)).toBe('8000000');
  });

  it('un estado guardado con parámetros raros no mete reglas nuevas', async () => {
    const storage = memoryStorage();
    storage.rows.set(FRANCISCO_ID, { data: { rules: { idle_balance: { active: 'false', cushion: '1' }, nueva: { x: '1' } } }, version: 1 });
    await withDemoState(async () => undefined, storage);
    expect(getRules(FRANCISCO_ID).find((r) => r.type === 'idle_balance')!.active).toBe(true); // "active" guardado no cuenta
    expect(param('idle_balance', 'cushion')).toBe('1');
    expect(getRules(FRANCISCO_ID).some((r) => (r.type as string) === 'nueva')).toBe(false);
  });

  it('un valor guardado mal formado se descarta y queda el del seed', async () => {
    const storage = memoryStorage();
    storage.rows.set(FRANCISCO_ID, { data: { rules: { daily_cap: { amount: '8.000.000' }, fx_alert: { convertPercent: 'abc' } } }, version: 1 });
    await withDemoState(async () => undefined, storage);
    expect(param('daily_cap', 'amount')).toBe('8000000');
    expect(param('fx_alert', 'convertPercent')).toBe('50');
  });
});

describe('campos de saldo ocioso y redondeo (D18/D19)', () => {
  it('se editan sin cambiar si la regla está prendida', () => {
    const r = updateRules(FRANCISCO_ID, { idleHours: '2', idlePercent: '40', roundMultiple: '5.000', roundBatchAt: '21:30' });
    expect(r).toEqual({ ok: true, changed: ['idleHours', 'idlePercent', 'roundMultiple', 'roundBatchAt'] });
    expect(param('idle_balance', 'idleHours')).toBe('2');
    expect(param('idle_balance', 'percent')).toBe('40');
    expect(param('round_up', 'multiple')).toBe('5000');
    expect(param('round_up', 'batchAt')).toBe('21:30');
    expect(getRules(FRANCISCO_ID).find((x) => x.type === 'idle_balance')!.active).toBe(true);
  });
  it('valida horas, porcentaje, múltiplo y hora del lote', () => {
    expect(updateRules(FRANCISCO_ID, { idleHours: '0' }).ok).toBe(false);
    expect(updateRules(FRANCISCO_ID, { idleHours: '100' }).ok).toBe(false);
    expect(updateRules(FRANCISCO_ID, { idlePercent: '0' }).ok).toBe(false);
    expect(updateRules(FRANCISCO_ID, { idlePercent: '101' }).ok).toBe(false);
    expect(updateRules(FRANCISCO_ID, { roundMultiple: '500' }).ok).toBe(false);
    expect(updateRules(FRANCISCO_ID, { roundMultiple: '200000' }).ok).toBe(false);
    expect(updateRules(FRANCISCO_ID, { roundBatchAt: '25:00' }).ok).toBe(false);
    expect(param('idle_balance', 'idleHours')).toBe('4');
  });
  it('el vigía usa las horas y el lote de las reglas (prendidas desde el seed)', async () => {
    const { watcherConfigFromRules } = await import('./store');
    updateRules(FRANCISCO_ID, { idleHours: '2', roundBatchAt: '21:30' });
    expect(watcherConfigFromRules(FRANCISCO_ID)).toEqual({ idleHours: '2', batchAt: '21:30' });
  });
});
