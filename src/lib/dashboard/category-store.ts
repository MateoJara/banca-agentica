// Categorías de Francisco (D24, D28): las de fábrica más lo que él cambie en /reglas, /resumen o por el chat. Se guardan en
// el estado de la demo, así cada sesión tiene las suyas (D16) y "Reiniciar" las devuelve a las de fábrica.
// También guarda los movimientos que Francisco movió a mano a otra categoría.
import { z } from 'zod';
import { registerDemoPart } from '@/lib/db/demo-state';
import {
  CATEGORY_COLORS,
  DEFAULT_CATEGORIES,
  fallbackCategory,
  findCategory,
  MAX_CATEGORIES,
  sinTildes,
  slugFor,
  type Category,
} from './categories';

type State = { categories: Category[] | null; assignments: Record<string, string> };

const globalForCats = globalThis as unknown as { categoryState?: State };

function state(): State {
  globalForCats.categoryState ??= { categories: null, assignments: {} };
  return globalForCats.categoryState;
}

const clone = (cats: readonly Category[]): Category[] => cats.map((c) => ({ ...c, keywords: [...c.keywords] }));

/** Las categorías vigentes (las de fábrica si Francisco no ha cambiado nada). */
export function getCategories(): Category[] {
  return clone(state().categories ?? DEFAULT_CATEGORIES);
}

/** Movimientos que Francisco pasó a mano a otra categoría: id del movimiento → id de la categoría. */
export function getAssignments(): Record<string, string> {
  return { ...state().assignments };
}

// --- Validación ---

const Label = z
  .string()
  .trim()
  .min(1, 'Ponle un nombre')
  .max(24, 'Máximo 24 letras')
  .regex(/^[\p{L}\p{N} .,&'-]+$/u, 'Usa solo letras, números y espacios');
const Keyword = z.string().trim().min(2, 'Cada palabra clave necesita al menos 2 letras').max(40);
const Budget = z
  .string()
  .trim()
  .transform((s) => s.replace(/[$\s.]/g, '').replace(',', '.'))
  .refine((s) => s === '' || /^\d{1,10}(\.\d{1,2})?$/.test(s), 'El presupuesto debe ser un número en pesos')
  .transform((s) => (s === '' ? undefined : String(Math.round(Number(s)))));
const Color = z.string().regex(/^#[0-9a-f]{6}$/i, 'Color no válido');

const StoredCategory = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  label: Label,
  color: Color,
  keywords: z.array(Keyword).max(40),
  budget: z.string().regex(/^\d{1,10}$/).optional(),
});

/** "veterinaria, purina;  Pet shop" → ["veterinaria", "purina", "pet shop"], sin repetidas. */
export function parseKeywords(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[,;\n]/)) {
    const k = raw.trim().replace(/\s+/g, ' ').toLowerCase();
    if (k && !out.some((o) => sinTildes(o) === sinTildes(k))) out.push(k);
  }
  return out;
}

export type CategoryInput = { label?: string; color?: string; keywords?: string; budget?: string };
export type CategoryResult = { ok: true; category: Category } | { ok: false; error: string };

function check<T>(schema: z.ZodType<T>, value: unknown): { ok: true; value: T } | { ok: false; error: string } {
  const r = schema.safeParse(value);
  return r.success ? { ok: true, value: r.data } : { ok: false, error: r.error.issues[0]?.message ?? 'Dato no válido' };
}

function save(cats: Category[]): void {
  state().categories = cats;
}

/** Crea una categoría. Máximo 12 (las columnas de la plantilla) y sin nombres repetidos. */
export function addCategory(input: CategoryInput): CategoryResult {
  const cats = getCategories();
  if (cats.length >= MAX_CATEGORIES) {
    return { ok: false, error: `Ya tienes ${MAX_CATEGORIES} categorías, el máximo. Borra o renombra una para hacer espacio.` };
  }
  const label = check(Label, input.label ?? '');
  if (!label.ok) return label;
  if (findCategory(cats, label.value)) return { ok: false, error: `Ya tienes una categoría llamada ${label.value}.` };
  const budget = check(Budget, input.budget ?? '');
  if (!budget.ok) return budget;
  const keywords = parseKeywords(input.keywords ?? '');
  const kw = check(z.array(Keyword).max(40, 'Máximo 40 palabras clave'), keywords);
  if (!kw.ok) return kw;
  const usedColors = new Set(cats.map((c) => c.color));
  const color = input.color && Color.safeParse(input.color).success ? input.color : (CATEGORY_COLORS.find((c) => !usedColors.has(c)) ?? CATEGORY_COLORS[0]);
  const category: Category = { id: slugFor(label.value, cats.map((c) => c.id)), label: label.value, color, keywords: kw.value };
  if (budget.value) category.budget = budget.value;
  // La de respaldo ("Otros") se queda de última
  const fb = cats.findIndex((c) => c.id === fallbackCategory(cats).id);
  cats.splice(fb >= 0 ? fb : cats.length, 0, category);
  save(cats);
  return { ok: true, category };
}

/** Cambia nombre, color, palabras clave o presupuesto. Lo que no venga se queda igual. */
export function updateCategory(id: string, input: CategoryInput): CategoryResult {
  const cats = getCategories();
  const cat = cats.find((c) => c.id === id);
  if (!cat) return { ok: false, error: 'Esa categoría ya no existe.' };
  if (input.label !== undefined) {
    const label = check(Label, input.label);
    if (!label.ok) return label;
    const other = findCategory(cats, label.value);
    if (other && other.id !== id) return { ok: false, error: `Ya tienes una categoría llamada ${label.value}.` };
    cat.label = label.value;
  }
  if (input.color !== undefined) {
    const color = check(Color, input.color);
    if (!color.ok) return color;
    cat.color = color.value;
  }
  if (input.keywords !== undefined) {
    const kw = check(z.array(Keyword).max(40, 'Máximo 40 palabras clave'), parseKeywords(input.keywords));
    if (!kw.ok) return kw;
    cat.keywords = kw.value;
  }
  if (input.budget !== undefined) {
    const budget = check(Budget, input.budget);
    if (!budget.ok) return budget;
    if (budget.value) cat.budget = budget.value;
    else delete cat.budget;
  }
  save(cats);
  return { ok: true, category: { ...cat } };
}

/**
 * Cambia el presupuesto de varias categorías a la vez (los topes por categoría de /reglas). Un valor vacío le
 * quita el presupuesto. Si uno no es válido no se guarda ninguno.
 */
export function setBudgets(budgets: Record<string, string>): { ok: true; changed: number } | { ok: false; error: string } {
  const cats = getCategories();
  let changed = 0;
  for (const [id, raw] of Object.entries(budgets)) {
    const cat = cats.find((c) => c.id === id);
    if (!cat) return { ok: false, error: 'Una de las categorías ya no existe. Recarga la página.' };
    const budget = check(Budget, raw);
    if (!budget.ok) return { ok: false, error: `${cat.label}: ${budget.error}` };
    if (budget.value === cat.budget) continue;
    if (budget.value) cat.budget = budget.value;
    else delete cat.budget;
    changed++;
  }
  if (changed > 0) save(cats);
  return { ok: true, changed };
}

/** Agrega palabras clave a una categoría y se las quita a las demás (así "Netflix" queda solo en una). */
export function addKeywords(id: string, keywords: string[]): CategoryResult {
  const cats = getCategories();
  const cat = cats.find((c) => c.id === id);
  if (!cat) return { ok: false, error: 'Esa categoría ya no existe.' };
  const clean = parseKeywords(keywords.join(','));
  const kw = check(z.array(Keyword).min(1, 'Dime qué palabra agregar'), clean);
  if (!kw.ok) return kw;
  for (const c of cats) {
    if (c.id === id) continue;
    c.keywords = c.keywords.filter((k) => !clean.some((n) => sinTildes(n) === sinTildes(k)));
  }
  for (const k of clean) if (!cat.keywords.some((o) => sinTildes(o) === sinTildes(k))) cat.keywords.push(k);
  if (cat.keywords.length > 40) return { ok: false, error: 'Máximo 40 palabras clave' };
  save(cats);
  return { ok: true, category: { ...cat, keywords: [...cat.keywords] } };
}

/** Borra una categoría. Sus gastos pasan a la de respaldo ("Otros"), que no se puede borrar. */
export function removeCategory(id: string): CategoryResult {
  const cats = getCategories();
  const cat = cats.find((c) => c.id === id);
  if (!cat) return { ok: false, error: 'Esa categoría ya no existe.' };
  if (cat.id === fallbackCategory(cats).id) {
    return { ok: false, error: `${cat.label} es donde caen los gastos sin categoría; no se puede borrar.` };
  }
  save(cats.filter((c) => c.id !== id));
  const a = state().assignments;
  for (const [tx, c] of Object.entries(a)) if (c === id) delete a[tx];
  return { ok: true, category: cat };
}

/** Pasa un movimiento puntual a otra categoría (gana sobre las palabras clave). */
export function assignMovement(txId: string, categoryId: string): CategoryResult {
  const cat = getCategories().find((c) => c.id === categoryId);
  if (!cat) return { ok: false, error: 'Esa categoría ya no existe.' };
  if (!/^[\w:.-]{1,80}$/.test(txId)) return { ok: false, error: 'Movimiento no válido.' };
  state().assignments[txId] = categoryId;
  return { ok: true, category: cat };
}

/** Vuelve a las categorías de fábrica (Reiniciar del panel). */
export function resetCategories(): void {
  globalForCats.categoryState = { categories: null, assignments: {} };
}

// Al cargar, un estado viejo o raro no rompe nada: lo que no pase la validación se descarta
function sanitize(data: unknown): State {
  const out: State = { categories: null, assignments: {} };
  if (!data || typeof data !== 'object') return out;
  const d = data as { categories?: unknown; assignments?: unknown };
  const cats = z.array(StoredCategory).min(1).max(MAX_CATEGORIES).safeParse(d.categories);
  if (cats.success && new Set(cats.data.map((c) => c.id)).size === cats.data.length) out.categories = cats.data;
  const ids = new Set((out.categories ?? DEFAULT_CATEGORIES).map((c) => c.id));
  if (d.assignments && typeof d.assignments === 'object') {
    for (const [tx, c] of Object.entries(d.assignments as Record<string, unknown>)) {
      if (typeof c === 'string' && ids.has(c) && /^[\w:.-]{1,80}$/.test(tx)) out.assignments[tx] = c;
    }
  }
  return out;
}

registerDemoPart('categories', {
  dump: () => structuredClone(state()),
  load: (data) => {
    globalForCats.categoryState = sanitize(data);
  },
});
