'use server';
// D24 Categorías de Francisco desde /resumen: crear, cambiar, borrar y mover un movimiento. Corre dentro de
// withDemoState para que se guarden en su sesión (D16). El redirect va afuera: lanza una excepción y
// adentro no se guardaría.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { withDemoState } from '@/lib/db/demo-state';
import { addCategory, assignMovement, removeCategory, resetCategories, updateCategory } from '@/lib/dashboard/category-store';

const field = (f: FormData, name: string) => {
  const v = f.get(name);
  return typeof v === 'string' ? v : undefined;
};

function back(result: { ok: true } | { ok: false; error: string }, ok: string, anchor = 'categorias'): never {
  revalidatePath('/resumen');
  if (!result.ok) redirect(`/resumen?error=${encodeURIComponent(result.error)}&at=${anchor}`);
  redirect(`/resumen?ok=${encodeURIComponent(ok)}&at=${anchor}`);
}

export async function saveCategoryAction(formData: FormData): Promise<void> {
  const id = field(formData, 'id');
  const input = {
    label: field(formData, 'label'),
    color: field(formData, 'color'),
    keywords: field(formData, 'keywords'),
    budget: field(formData, 'budget'),
  };
  const result = await withDemoState(async () => (id ? updateCategory(id, input) : addCategory(input)));
  back(result, result.ok ? (id ? `Guardaste ${result.category.label}.` : `Creaste ${result.category.label}.`) : '');
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  const result = await withDemoState(async () => removeCategory(field(formData, 'id') ?? ''));
  back(result, result.ok ? `Borraste ${result.category.label}. Sus gastos pasan a Otros.` : '');
}

export async function moveMovementAction(formData: FormData): Promise<void> {
  const result = await withDemoState(async () => assignMovement(field(formData, 'tx') ?? '', field(formData, 'category') ?? ''));
  back(result, result.ok ? `Movimiento movido a ${result.category.label}.` : '', 'movimientos');
}

export async function resetCategoriesAction(): Promise<void> {
  await withDemoState(async () => resetCategories());
  back({ ok: true }, 'Volviste a las categorías de fábrica.');
}
