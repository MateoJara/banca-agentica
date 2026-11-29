// "Tus categorías" en /resumen: crear, guardar, borrar, mover un movimiento y volver a las de fábrica.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAssignments, getCategories } from '@/lib/dashboard/category-store';
import { resetDemo } from '@/app/panel/demo';
import { destino, form } from '@/test/next-mocks';

vi.mock('next/navigation', async () => {
  const { Redirected } = await import('@/test/next-mocks');
  return { redirect: (url: string) => { throw new Redirected(url); } };
});
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

const { deleteCategoryAction, moveMovementAction, resetCategoriesAction, saveBudgetsAction, saveCategoryAction } = await import('./actions');
const ok = (text: string, at = 'categorias') => `/resumen?ok=${encodeURIComponent(text)}&at=${at}`;

beforeEach(async () => {
  await resetDemo();
});

describe('acciones de categorías', () => {
  it('guardar cambia nombre, presupuesto, color y palabras clave', async () => {
    const url = await destino(() =>
      saveCategoryAction(form({ id: 'comida', label: 'Mercado', budget: '$ 1.200.000', color: '#00ffa3', keywords: 'mercado, rappi' })),
    );
    expect(url).toBe(ok('Guardaste Mercado.'));
    expect(getCategories().find((c) => c.id === 'comida')).toMatchObject({ label: 'Mercado', budget: '1200000', keywords: ['mercado', 'rappi'] });
  });

  it('crear sin espacio da error visible; al borrar una, se puede', async () => {
    expect(await destino(() => saveCategoryAction(form({ label: 'Mascotas' })))).toMatch(/^\/resumen\?error=.*m%C3%A1ximo.*&at=categorias$/);
    expect(await destino(() => deleteCategoryAction(form({ id: 'regalos' })))).toBe(ok('Borraste Regalos. Sus gastos pasan a Otros.'));
    expect(await destino(() => saveCategoryAction(form({ label: 'Mascotas', keywords: 'veterinaria' })))).toBe(ok('Creaste Mascotas.'));
    expect(getCategories().map((c) => c.id)).toContain('mascotas');
  });

  it('mover un movimiento y volver a las de fábrica', async () => {
    expect(await destino(() => moveMovementAction(form({ tx: 'tx-002', category: 'salud' })))).toBe(ok('Movimiento movido a Salud.', 'movimientos'));
    expect(getAssignments()).toEqual({ 'tx-002': 'salud' });
    expect(await destino(() => moveMovementAction(form({ tx: 'tx-002', category: '' })))).toMatch(/error=/);
    await destino(() => saveCategoryAction(form({ id: 'comida', label: 'Mercado' })));
    expect(await destino(() => resetCategoriesAction())).toBe(ok('Volviste a las categorías de fábrica.'));
    expect(getCategories().find((c) => c.id === 'comida')!.label).toBe('Comida');
    expect(getAssignments()).toEqual({});
  });
});

describe('desde /reglas (D28)', () => {

  it('los topes por categoría se guardan todos juntos y se vuelve a /reglas', async () => {
    const url = await destino(() =>
      saveBudgetsAction(form({ returnTo: '/reglas', 'budget:comida': '800.000', 'budget:viajes': '$ 250.000', 'budget:otros': '' })),
    );
    expect(url).toBe(`/reglas?catok=${encodeURIComponent('Listo, guardé tus topes por categoría.')}&at=topes`);
    const cats = getCategories();
    expect(cats.find((c) => c.id === 'comida')!.budget).toBe('800000');
    expect(cats.find((c) => c.id === 'viajes')!.budget).toBe('250000');
    expect(cats.find((c) => c.id === 'otros')!.budget).toBeUndefined();
  });

  it('si un tope no es válido no se guarda ninguno', async () => {
    const url = await destino(() => saveBudgetsAction(form({ returnTo: '/reglas', 'budget:comida': '900000', 'budget:casa': 'mucho' })));
    expect(url).toMatch(/^\/reglas\?caterror=Casa.*&at=topes$/);
    expect(getCategories().find((c) => c.id === 'comida')!.budget).toBe('700000');
  });

  it('crear, borrar y volver a las de fábrica también vuelven a /reglas; otra dirección no se acepta', async () => {
    expect(await destino(() => deleteCategoryAction(form({ id: 'regalos', returnTo: '/reglas' })))).toBe(
      `/reglas?catok=${encodeURIComponent('Borraste Regalos. Sus gastos pasan a Otros.')}&at=categorias`,
    );
    expect(await destino(() => saveCategoryAction(form({ label: 'Mascotas', returnTo: 'https://otro.sitio' })))).toBe(ok('Creaste Mascotas.'));
    expect(await destino(() => resetCategoriesAction(form({ returnTo: '/reglas' })))).toMatch(/^\/reglas\?catok=/);
  });
});
