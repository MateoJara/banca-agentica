'use server';
// D24 Categorías de Francisco desde /resumen y /reglas (D28): crear, cambiar, borrar, topes y mover un movimiento. Corre dentro de
// withDemoState para que se guarden en su sesión (D16). El redirect va afuera: lanza una excepción y
// adentro no se guardaría.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { withDemoState } from '@/lib/db/demo-state';
import { addCategory, assignMovement, removeCategory, resetCategories, setBudgets, updateCategory } from '@/lib/dashboard/category-store';

const field = (f: FormData, name: string) => {
  const v = f.get(name);
  return typeof v === 'string' ? v : undefined;
};

// D28: las categorías y sus topes también se cambian desde /reglas; solo se vuelve a una de estas dos páginas
const RETURN_TO = ['/resumen', '/reglas'] as const;
type ReturnTo = (typeof RETURN_TO)[number];
const returnTo = (f?: FormData): ReturnTo => {
  const v = f ? field(f, 'returnTo') : undefined;
  return RETURN_TO.find((r) => r === v) ?? '/resumen';
};

function back(result: { ok: true } | { ok: false; error: string }, ok: string, anchor = 'categorias', to: ReturnTo = '/resumen'): never {
  revalidatePath('/resumen');
  revalidatePath('/reglas');
  revalidatePath('/historial');
  if (to === '/reglas') {
    // En /reglas, "ok" y "error" son del formulario de reglas: las categorías usan los suyos. El redirect
    // pierde el #ancla: "at" dice a qué sección volver
    if (!result.ok) redirect(`/reglas?caterror=${encodeURIComponent(result.error)}&at=${anchor}`);
    redirect(`/reglas?catok=${encodeURIComponent(ok)}&at=${anchor}`);
  }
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
  back(result, result.ok ? (id ? `Guardaste ${result.category.label}.` : `Creaste ${result.category.label}.`) : '', 'categorias', returnTo(formData));
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  const result = await withDemoState(async () => removeCategory(field(formData, 'id') ?? ''));
  back(result, result.ok ? `Borraste ${result.category.label}. Sus gastos pasan a Otros.` : '', 'categorias', returnTo(formData));
}

export async function moveMovementAction(formData: FormData): Promise<void> {
  const result = await withDemoState(async () => assignMovement(field(formData, 'tx') ?? '', field(formData, 'category') ?? ''));
  back(result, result.ok ? `Movimiento movido a ${result.category.label}.` : '', 'movimientos');
}

export async function resetCategoriesAction(formData?: FormData): Promise<void> {
  await withDemoState(async () => resetCategories());
  back({ ok: true }, 'Volviste a las categorías de fábrica.', 'categorias', returnTo(formData));
}

/** Topes por categoría desde /reglas: un campo "budget:<id>" por categoría, todos en un solo guardado. */
export async function saveBudgetsAction(formData: FormData): Promise<void> {
  const budgets: Record<string, string> = {};
  for (const [name, value] of formData.entries()) {
    if (name.startsWith('budget:') && typeof value === 'string') budgets[name.slice('budget:'.length)] = value;
  }
  const result = await withDemoState(async () => setBudgets(budgets));
  const msg = result.ok ? (result.changed === 0 ? 'No cambiaste ningún tope.' : 'Listo, guardé tus topes por categoría.') : '';
  back(result, msg, 'topes', returnTo(formData));
}
