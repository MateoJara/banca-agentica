// Categorías editables de Francisco (D24): crear, cambiar, borrar, mover movimientos y guardarlas en la demo.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { DEFAULT_CATEGORIES, MAX_CATEGORIES } from './categories';
import {
  addCategory,
  addKeywords,
  assignMovement,
  getAssignments,
  getCategories,
  parseKeywords,
  removeCategory,
  resetCategories,
  updateCategory,
} from './category-store';

beforeEach(() => resetCategories());

describe('categorías editables', () => {
  it('sin cambios son las 12 de fábrica (copias: modificarlas no toca las de fábrica)', () => {
    const cats = getCategories();
    expect(cats.map((c) => c.id)).toEqual(DEFAULT_CATEGORIES.map((c) => c.id));
    cats[0].keywords.push('x');
    expect(getCategories()[0].keywords).not.toContain('x');
  });

  it('borrar una deja espacio para crear otra; Otros sigue de última', () => {
    expect(addCategory({ label: 'Mascotas' })).toMatchObject({ ok: false, error: expect.stringContaining('máximo') });
    expect(removeCategory('educacion').ok).toBe(true);
    const r = addCategory({ label: 'Mascotas', keywords: 'veterinaria, Purina;  pet shop', budget: '$ 150.000' });
    expect(r).toMatchObject({ ok: true, category: { id: 'mascotas', label: 'Mascotas', keywords: ['veterinaria', 'purina', 'pet shop'], budget: '150000' } });
    const cats = getCategories();
    expect(cats).toHaveLength(MAX_CATEGORIES);
    expect(cats.at(-1)!.id).toBe('otros');
    expect(cats.at(-2)!.id).toBe('mascotas');
  });

  it('no acepta nombres vacíos, repetidos (sin importar tildes) ni presupuestos raros', () => {
    removeCategory('educacion');
    expect(addCategory({ label: '  ' }).ok).toBe(false);
    expect(addCategory({ label: 'COMIDA' })).toMatchObject({ ok: false, error: expect.stringContaining('Ya tienes') });
    expect(addCategory({ label: 'Educacion' }).ok).toBe(true);
    expect(updateCategory('comida', { budget: 'mucho' }).ok).toBe(false);
    expect(updateCategory('comida', { label: '<script>' }).ok).toBe(false);
  });

  it('renombrar, presupuesto, color y quitar el presupuesto', () => {
    expect(updateCategory('comida', { label: 'Mercado', budget: '1.200.000', color: '#00ffa3' })).toMatchObject({
      ok: true,
      category: { label: 'Mercado', budget: '1200000', color: '#00ffa3' },
    });
    expect(updateCategory('comida', { label: 'Casa' }).ok).toBe(false); // ya existe
    const cleared = updateCategory('comida', { budget: '' });
    expect(cleared.ok && cleared.category.budget).toBeUndefined();
    expect(updateCategory('no-existe', { label: 'X' }).ok).toBe(false);
  });

  it('una palabra clave queda en una sola categoría', () => {
    expect(addKeywords('servicios', ['Netflix']).ok).toBe(true);
    const cats = getCategories();
    expect(cats.find((c) => c.id === 'servicios')!.keywords).toContain('netflix');
    expect(cats.find((c) => c.id === 'entretenimiento')!.keywords).not.toContain('netflix');
  });

  it('Otros no se puede borrar y al borrar una categoría se olvidan sus movimientos movidos a mano', () => {
    expect(removeCategory('otros').ok).toBe(false);
    expect(assignMovement('hist-12', 'salud').ok).toBe(true);
    expect(assignMovement('hist-13', 'no-existe').ok).toBe(false);
    expect(assignMovement('<x>', 'salud').ok).toBe(false);
    expect(getAssignments()).toEqual({ 'hist-12': 'salud' });
    removeCategory('salud');
    expect(getAssignments()).toEqual({});
  });

  it('palabras clave separadas por coma o punto y coma, sin repetidas', () => {
    expect(parseKeywords('Rappi, rappi ; Domicilios\nIfood')).toEqual(['rappi', 'domicilios', 'ifood']);
  });

  it('se guardan en el estado de la demo y un estado dañado no rompe nada', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => {
      updateCategory('comida', { label: 'Mercado' });
      assignMovement('hist-1', 'casa');
    }, storage);
    resetCategories();
    await withDemoState(async () => {
      expect(getCategories().find((c) => c.id === 'comida')!.label).toBe('Mercado');
      expect(getAssignments()).toEqual({ 'hist-1': 'casa' });
    }, storage);
    // Estado viejo o raro: vuelve a las de fábrica
    const bad = memoryStorage();
    await bad.save('francisco', { categories: { categories: [{ id: 'X Y', label: '' }], assignments: { a: 'no-existe' } } }, null);
    await withDemoState(async () => {
      expect(getCategories()).toHaveLength(DEFAULT_CATEGORIES.length);
      expect(getAssignments()).toEqual({});
    }, bad);
  });
});
