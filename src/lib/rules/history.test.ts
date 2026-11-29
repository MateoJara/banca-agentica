// Historial de cambios de reglas y "Deshacer" (/reglas, P2).
import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { advance, resetClock } from '@/lib/watcher/clock';
import { canUndo, currentValues, HISTORY_LIMIT, resetRules, rulesHistory, undoLastChange, updateRules } from './store';

function wipeMemory() {
  const g = globalThis as Record<string, unknown>;
  delete g.rulesOverrides;
  delete g.rulesHistory;
}

beforeEach(() => {
  wipeMemory();
  resetRules();
  resetClock();
});

describe('historial de cambios', () => {
  it('sin cambios está vacío', () => {
    expect(rulesHistory(FRANCISCO_ID)).toEqual([]);
  });

  it('cada guardado queda con la hora de la demo y el antes y el después de cada campo', () => {
    updateRules(FRANCISCO_ID, { cushion: '500.000', savePercent: '30' });
    expect(rulesHistory(FRANCISCO_ID)).toEqual([
      {
        at: '2026-11-28T09:00:00-05:00',
        changes: [
          { field: 'cushion', from: '300000', to: '500000' },
          { field: 'savePercent', from: '20', to: '30' },
        ],
      },
    ]);
  });

  it('el más reciente va primero', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    advance(1);
    updateRules(FRANCISCO_ID, { dailyCap: '2000000' });
    expect(rulesHistory(FRANCISCO_ID).map((s) => s.changes[0].field)).toEqual(['dailyCap', 'cushion']);
    expect(rulesHistory(FRANCISCO_ID)[0].at).toBe('2026-11-28T10:00:00-05:00');
  });

  it('un guardado sin cambios o inválido no deja registro', () => {
    updateRules(FRANCISCO_ID, { cushion: '300.000' }); // igual al actual
    updateRules(FRANCISCO_ID, { taxPercent: '150' }); // inválido
    expect(rulesHistory(FRANCISCO_ID)).toEqual([]);
  });

  it(`guarda como máximo ${HISTORY_LIMIT} cambios`, () => {
    for (let i = 1; i <= HISTORY_LIMIT + 5; i++) updateRules(FRANCISCO_ID, { cushion: String(300000 + i) });
    expect(rulesHistory(FRANCISCO_ID)).toHaveLength(HISTORY_LIMIT);
    expect(rulesHistory(FRANCISCO_ID)[0].changes[0].to).toBe(String(300000 + HISTORY_LIMIT + 5));
  });

  it('otro usuario no tiene historial', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    expect(rulesHistory('otra')).toEqual([]);
  });

  it('Reiniciar lo borra', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    resetRules();
    expect(rulesHistory(FRANCISCO_ID)).toEqual([]);
  });
});

describe('deshacer', () => {
  it('vuelve cada campo del último guardado a su valor anterior y deja registrado el Deshacer', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    updateRules(FRANCISCO_ID, { savePercent: '30', dailyCap: '2000000' });
    const r = undoLastChange(FRANCISCO_ID);
    expect(r).toEqual({
      ok: true,
      undone: [
        { field: 'savePercent', from: '20', to: '30' },
        { field: 'dailyCap', from: '8000000', to: '2000000' },
      ],
    });
    expect(currentValues(FRANCISCO_ID)).toMatchObject({ cushion: '500000', savePercent: '20', dailyCap: '8000000' });
    const h = rulesHistory(FRANCISCO_ID);
    expect(h).toHaveLength(3);
    // Arriba, el Deshacer con los cambios al revés; debajo, el cambio deshecho marcado; al fondo, el primero
    expect(h[0]).toMatchObject({
      kind: 'undo',
      changes: [
        { field: 'savePercent', from: '30', to: '20' },
        { field: 'dailyCap', from: '2000000', to: '8000000' },
      ],
    });
    expect(h[1]).toMatchObject({ undone: true });
    expect(h[2].undone).toBeUndefined();
  });

  it('Deshacer después de un Deshacer toma el cambio anterior, no deshace el Deshacer', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    updateRules(FRANCISCO_ID, { cushion: '700000' });
    undoLastChange(FRANCISCO_ID); // 700.000 → 500.000
    expect(undoLastChange(FRANCISCO_ID)).toMatchObject({ ok: true, undone: [{ field: 'cushion', from: '300000', to: '500000' }] });
    expect(currentValues(FRANCISCO_ID).cushion).toBe('300000');
    expect(canUndo(FRANCISCO_ID)).toBe(false);
  });

  it('un cambio nuevo después de deshacer se puede deshacer y no revive lo deshecho', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    undoLastChange(FRANCISCO_ID);
    updateRules(FRANCISCO_ID, { dailyCap: '2000000' });
    undoLastChange(FRANCISCO_ID);
    expect(currentValues(FRANCISCO_ID)).toMatchObject({ cushion: '300000', dailyCap: '8000000' });
    expect(canUndo(FRANCISCO_ID)).toBe(false);
  });

  it('deshacer dos veces vuelve al seed', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    updateRules(FRANCISCO_ID, { cushion: '700000' });
    undoLastChange(FRANCISCO_ID);
    undoLastChange(FRANCISCO_ID);
    expect(currentValues(FRANCISCO_ID).cushion).toBe('300000');
    expect(undoLastChange(FRANCISCO_ID)).toEqual({ ok: false, error: 'No hay cambios para deshacer.' });
  });

  it('otro usuario no puede deshacer', () => {
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    expect(undoLastChange('otra')).toMatchObject({ ok: false });
    expect(currentValues(FRANCISCO_ID).cushion).toBe('500000');
  });
});

describe('estado de la demo', () => {
  it('el historial y el deshacer sobreviven a otra instancia de la misma sesión', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => updateRules(FRANCISCO_ID, { cushion: '500000' }), storage);
    wipeMemory();
    expect(await withDemoState(async () => rulesHistory(FRANCISCO_ID).length, storage)).toBe(1);
    wipeMemory();
    await withDemoState(async () => undoLastChange(FRANCISCO_ID), storage);
    wipeMemory();
    expect(
      await withDemoState(async () => [currentValues(FRANCISCO_ID).cushion, rulesHistory(FRANCISCO_ID).map((s) => s.kind ?? (s.undone ? 'deshecho' : 'cambio'))], storage),
    ).toEqual(['300000', ['undo', 'deshecho']]);
    wipeMemory();
    expect(await withDemoState(async () => canUndo(FRANCISCO_ID), storage)).toBe(false);
  });

  it('un historial guardado mal formado se descarta', async () => {
    const storage = memoryStorage();
    storage.rows.set(FRANCISCO_ID, {
      data: {
        rulesHistory: [
          { at: '2026-11-28T09:00:00-05:00', changes: [{ field: 'cushion', from: '300000', to: '1' }] },
          { at: 'ayer', changes: [{ field: 'cushion', from: '1', to: '2' }] },
          { at: '2026-11-28T09:00:00-05:00', changes: [{ field: 'inventado', from: '1', to: '2' }] },
          { at: '2026-11-28T09:00:00-05:00', changes: [] },
          'basura',
        ],
      },
      version: 1,
    });
    await withDemoState(async () => undefined, storage);
    expect(rulesHistory(FRANCISCO_ID)).toHaveLength(1);
  });
});
