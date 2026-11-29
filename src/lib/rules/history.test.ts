// Historial de cambios de reglas y "Deshacer" (/reglas, P2).
import { beforeEach, describe, expect, it } from 'vitest';
import { LAURA_ID } from '@/lib/belo';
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
    expect(rulesHistory(LAURA_ID)).toEqual([]);
  });

  it('cada guardado queda con la hora de la demo y el antes y el después de cada campo', () => {
    updateRules(LAURA_ID, { cushion: '500.000', savePercent: '30' });
    expect(rulesHistory(LAURA_ID)).toEqual([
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
    updateRules(LAURA_ID, { cushion: '500000' });
    advance(1);
    updateRules(LAURA_ID, { dailyCap: '2000000' });
    expect(rulesHistory(LAURA_ID).map((s) => s.changes[0].field)).toEqual(['dailyCap', 'cushion']);
    expect(rulesHistory(LAURA_ID)[0].at).toBe('2026-11-28T10:00:00-05:00');
  });

  it('un guardado sin cambios o inválido no deja registro', () => {
    updateRules(LAURA_ID, { cushion: '300.000' }); // igual al actual
    updateRules(LAURA_ID, { taxPercent: '150' }); // inválido
    expect(rulesHistory(LAURA_ID)).toEqual([]);
  });

  it(`guarda como máximo ${HISTORY_LIMIT} cambios`, () => {
    for (let i = 1; i <= HISTORY_LIMIT + 5; i++) updateRules(LAURA_ID, { cushion: String(300000 + i) });
    expect(rulesHistory(LAURA_ID)).toHaveLength(HISTORY_LIMIT);
    expect(rulesHistory(LAURA_ID)[0].changes[0].to).toBe(String(300000 + HISTORY_LIMIT + 5));
  });

  it('otro usuario no tiene historial', () => {
    updateRules(LAURA_ID, { cushion: '500000' });
    expect(rulesHistory('otra')).toEqual([]);
  });

  it('Reiniciar lo borra', () => {
    updateRules(LAURA_ID, { cushion: '500000' });
    resetRules();
    expect(rulesHistory(LAURA_ID)).toEqual([]);
  });
});

describe('deshacer', () => {
  it('vuelve cada campo del último guardado a su valor anterior y deja registrado el Deshacer', () => {
    updateRules(LAURA_ID, { cushion: '500000' });
    updateRules(LAURA_ID, { savePercent: '30', dailyCap: '2000000' });
    const r = undoLastChange(LAURA_ID);
    expect(r).toEqual({
      ok: true,
      undone: [
        { field: 'savePercent', from: '20', to: '30' },
        { field: 'dailyCap', from: '8000000', to: '2000000' },
      ],
    });
    expect(currentValues(LAURA_ID)).toMatchObject({ cushion: '500000', savePercent: '20', dailyCap: '8000000' });
    const h = rulesHistory(LAURA_ID);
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
    updateRules(LAURA_ID, { cushion: '500000' });
    updateRules(LAURA_ID, { cushion: '700000' });
    undoLastChange(LAURA_ID); // 700.000 → 500.000
    expect(undoLastChange(LAURA_ID)).toMatchObject({ ok: true, undone: [{ field: 'cushion', from: '300000', to: '500000' }] });
    expect(currentValues(LAURA_ID).cushion).toBe('300000');
    expect(canUndo(LAURA_ID)).toBe(false);
  });

  it('un cambio nuevo después de deshacer se puede deshacer y no revive lo deshecho', () => {
    updateRules(LAURA_ID, { cushion: '500000' });
    undoLastChange(LAURA_ID);
    updateRules(LAURA_ID, { dailyCap: '2000000' });
    undoLastChange(LAURA_ID);
    expect(currentValues(LAURA_ID)).toMatchObject({ cushion: '300000', dailyCap: '8000000' });
    expect(canUndo(LAURA_ID)).toBe(false);
  });

  it('deshacer dos veces vuelve al seed', () => {
    updateRules(LAURA_ID, { cushion: '500000' });
    updateRules(LAURA_ID, { cushion: '700000' });
    undoLastChange(LAURA_ID);
    undoLastChange(LAURA_ID);
    expect(currentValues(LAURA_ID).cushion).toBe('300000');
    expect(undoLastChange(LAURA_ID)).toEqual({ ok: false, error: 'No hay cambios para deshacer.' });
  });

  it('otro usuario no puede deshacer', () => {
    updateRules(LAURA_ID, { cushion: '500000' });
    expect(undoLastChange('otra')).toMatchObject({ ok: false });
    expect(currentValues(LAURA_ID).cushion).toBe('500000');
  });
});

describe('estado de la demo', () => {
  it('el historial y el deshacer sobreviven a otra instancia de la misma sesión', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => updateRules(LAURA_ID, { cushion: '500000' }), storage);
    wipeMemory();
    expect(await withDemoState(async () => rulesHistory(LAURA_ID).length, storage)).toBe(1);
    wipeMemory();
    await withDemoState(async () => undoLastChange(LAURA_ID), storage);
    wipeMemory();
    expect(
      await withDemoState(async () => [currentValues(LAURA_ID).cushion, rulesHistory(LAURA_ID).map((s) => s.kind ?? (s.undone ? 'deshecho' : 'cambio'))], storage),
    ).toEqual(['300000', ['undo', 'deshecho']]);
    wipeMemory();
    expect(await withDemoState(async () => canUndo(LAURA_ID), storage)).toBe(false);
  });

  it('un historial guardado mal formado se descarta', async () => {
    const storage = memoryStorage();
    storage.rows.set(LAURA_ID, {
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
    expect(rulesHistory(LAURA_ID)).toHaveLength(1);
  });
});
