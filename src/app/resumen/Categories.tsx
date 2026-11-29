// "Tus categorías" en /resumen (D24): Francisco crea, renombra, cambia el color, las palabras clave y el presupuesto
// de cada categoría, o la borra. Formularios de servidor: funcionan sin JavaScript. Lo mismo se puede pedir
// en el chat ("crea la categoría Mascotas con veterinaria").
import Link from 'next/link';
import { CATEGORY_COLORS, FALLBACK_ID, MAX_CATEGORIES, type Category } from '@/lib/dashboard/categories';
import { pesos } from '@/lib/dashboard/format';
import { deleteCategoryAction, resetCategoriesAction, saveCategoryAction } from './actions';
import { ConfirmSubmit } from './ConfirmSubmit';

const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function ColorPicker({ name, value }: { name: string; value: string }) {
  return (
    <fieldset>
      <legend className="belo-label mb-2">Color</legend>
      <div className="flex flex-wrap gap-2">
        {CATEGORY_COLORS.map((c) => (
          <label key={c} className="cursor-pointer">
            <input type="radio" name={name} value={c} defaultChecked={c === value} className="peer sr-only" />
            <span
              className="block size-7 rounded-full ring-offset-2 ring-offset-belo-card transition peer-checked:ring-2 peer-checked:ring-white peer-focus-visible:ring-2 peer-focus-visible:ring-belo-violet-text"
              style={{ background: c }}
            />
            <span className="sr-only">{c}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Fields({ c }: { c?: Category }) {
  const key = c?.id ?? 'nueva';
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block">
        <span className="belo-label">Nombre</span>
        <input name="label" required maxLength={24} defaultValue={c?.label} placeholder="Ej.: Mascotas…" autoComplete="off" className="belo-input mt-1.5" />
      </label>
      <label className="block">
        <span className="belo-label">Presupuesto del mes (opcional)</span>
        <input name="budget" inputMode="numeric" defaultValue={c?.budget ? pesos(c.budget) : ''} placeholder="Ej.: $ 300.000…" autoComplete="off" className="belo-input mt-1.5" />
      </label>
      <label className="block sm:col-span-2">
        <span className="belo-label">Palabras clave, separadas por coma</span>
        <textarea
          name="keywords"
          rows={2}
          defaultValue={c?.keywords.join(', ')}
          placeholder="Ej.: veterinaria, purina, pet shop…"
          className="belo-input mt-1.5 resize-y"
        />
        <span className="mt-1 block text-xs text-belo-faint">Si la descripción de un gasto dice una de estas palabras, va en esta categoría.</span>
      </label>
      <div className="sm:col-span-2">
        <ColorPicker name="color" value={c?.color ?? CATEGORY_COLORS[0]} key={key} />
      </div>
    </div>
  );
}

export function Categories({
  categories,
  month,
  monthKey,
  error,
  returnTo = '/resumen',
}: {
  categories: Category[];
  month: Record<string, string>;
  monthKey: string;
  error?: string;
  returnTo?: '/resumen' | '/reglas';
}) {
  const back = <input type="hidden" name="returnTo" value={returnTo} />;
  const full = categories.length >= MAX_CATEGORIES;
  const monthName = MES_LARGO[Number(monthKey.slice(5, 7)) - 1] ?? 'este mes';
  return (
    <section id="categorias" className="belo-card scroll-mt-24 p-6" aria-labelledby="categorias-titulo">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="categorias-titulo" className="text-lg font-bold text-belo-ink">
            Tus categorías
          </h2>
          <p className="mt-1 max-w-xl text-sm">
            Son las columnas de tu Excel. Cámbiales el nombre, las palabras clave o el presupuesto; el resumen se
            reorganiza al instante. Máximo {MAX_CATEGORIES}.
          </p>
        </div>
        <Link href="/chat" className="belo-btn belo-btn-ghost !py-2 text-sm">
          O pídeselo al agente
        </Link>
      </div>

      {error && <p className="mt-4 rounded-2xl border border-belo-error/40 bg-belo-error/10 p-3 text-sm text-belo-error">{error}</p>}

      <ul className={`mt-5 grid grid-cols-1 gap-3 ${returnTo === '/reglas' ? '' : 'md:grid-cols-2'}`}>
        {categories.map((c) => {
          const spent = Number(month[c.id] ?? 0);
          const budget = c.budget ? Number(c.budget) : null;
          const pct = budget ? Math.min(100, (spent / budget) * 100) : 0;
          const over = budget !== null && spent > budget;
          return (
            <li key={c.id} className="min-w-0">
              <details className="dash-cat group rounded-2xl border border-white/[0.06] bg-white/[0.02] open:bg-white/[0.04]">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-belo-ink">{c.label}</span>
                    <span className="block truncate text-xs text-belo-faint">
                      {c.keywords.length ? c.keywords.slice(0, 4).join(', ') + (c.keywords.length > 4 ? '…' : '') : c.id === FALLBACK_ID ? 'Lo que no encaja en otra' : 'Sin palabras clave'}
                    </span>
                  </span>
                  <span className="text-right text-sm">
                    <span className={`block font-semibold ${over ? 'text-belo-error' : 'text-belo-ink'}`}>{pesos(spent)}</span>
                    <span className="block text-xs text-belo-faint">{budget ? `de ${pesos(budget)}` : monthName}</span>
                  </span>
                  <span className="text-belo-faint transition-transform group-open:rotate-90" aria-hidden="true">
                    ›
                  </span>
                </summary>
                {budget !== null && (
                  <div className="-mt-1 px-4 pb-3" aria-hidden="true">
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: over ? '#ff6b6b' : c.color }} />
                    </div>
                  </div>
                )}
                <div className="border-t border-white/[0.06] p-4">
                  <form action={saveCategoryAction} className="space-y-4">
                    <input type="hidden" name="id" value={c.id} />
                    {back}
                    <Fields c={c} />
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" className="belo-btn belo-btn-primary">
                        Guardar
                      </button>
                    </div>
                  </form>
                  {c.id !== FALLBACK_ID && (
                    <form action={deleteCategoryAction} className="mt-2">
                      <input type="hidden" name="id" value={c.id} />
                      {back}
                      <ConfirmSubmit
                        message={`¿Borrar la categoría ${c.label}? Sus gastos pasan a Otros.`}
                        className="text-sm font-semibold text-belo-error underline-offset-2 hover:underline"
                      >
                        Borrar {c.label} (sus gastos pasan a Otros)
                      </ConfirmSubmit>
                    </form>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>

      <details className="mt-4 rounded-2xl border border-dashed border-white/15 p-4" open={false}>
        <summary className="cursor-pointer list-none font-semibold text-belo-violet-text [&::-webkit-details-marker]:hidden">+ Nueva categoría</summary>
        {full ? (
          <p className="mt-3 text-sm">Ya tienes {MAX_CATEGORIES}, las columnas que caben en tu Excel. Borra o renombra una para hacer espacio.</p>
        ) : (
          <form action={saveCategoryAction} className="mt-4 space-y-4">
            {back}
            <Fields />
            <button type="submit" className="belo-btn belo-btn-primary">
              Crear categoría
            </button>
          </form>
        )}
      </details>

      <form action={resetCategoriesAction} className="mt-4 text-right">
        {back}
        <ConfirmSubmit
          message="¿Volver a las 12 categorías de fábrica? Se pierden los cambios que hiciste."
          className="text-xs text-belo-faint underline-offset-2 hover:text-belo-ink hover:underline"
        >
          Volver a las categorías de fábrica
        </ConfirmSubmit>
      </form>
    </section>
  );
}
