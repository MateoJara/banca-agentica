// Topes por categoría en /reglas (D27): el presupuesto del mes de cada categoría del resumen, todos en un
// formulario. Suman contra los "Pesos para el mes" de la regla de reparto, que es el presupuesto total.
// Formulario de servidor: funciona sin JavaScript.
import Decimal from 'decimal.js';
import type { Category } from '@/lib/dashboard/categories';
import { pesos } from '@/lib/dashboard/format';
import { saveBudgetsAction } from '@/app/resumen/actions';

export type CategoryBudgetsProps = {
  categories: Category[];
  spent: Record<string, string>; // lo gastado este mes por categoría
  monthName: string; // "noviembre"
  monthlyPesos: string; // presupuesto total del mes
};

export function CategoryBudgets({ categories, spent, monthName, monthlyPesos }: CategoryBudgetsProps) {
  const total = categories.reduce((acc, c) => acc.plus(c.budget ?? 0), new Decimal(0));
  const over = total.gt(monthlyPesos);
  return (
    <section id="topes" className="belo-card scroll-mt-6 p-6" aria-labelledby="topes-titulo">
      <h3 id="topes-titulo" className="text-lg font-bold text-belo-ink">
        Topes por categoría
      </h3>
      <p className="mt-1 text-sm">
        Cuánto quieres gastar al mes en cada cosa. El resumen te muestra cuánto llevas contra cada tope y el Excel los
        usa como &quot;Esperado mensual&quot;. Déjalo vacío si no quieres tope.
      </p>
      <form action={saveBudgetsAction} className="mt-4 space-y-3">
        <input type="hidden" name="returnTo" value="/reglas" />
        <ul className="divide-y divide-white/[0.06]">
          {categories.map((c) => {
            const used = new Decimal(spent[c.id] ?? 0);
            const pass = c.budget !== undefined && used.gt(c.budget);
            return (
              <li key={c.id} className="flex items-center gap-3 py-2">
                <span className="size-3 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                <label htmlFor={`tope-${c.id}`} className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-belo-ink">{c.label}</span>
                  <span className={`block text-xs ${pass ? 'text-belo-error' : 'text-belo-faint'}`}>
                    Llevas {pesos(used.toFixed(2))} en {monthName}
                    {pass ? ', ya pasaste el tope' : ''}
                  </span>
                </label>
                <input
                  id={`tope-${c.id}`}
                  name={`budget:${c.id}`}
                  inputMode="numeric"
                  autoComplete="off"
                  defaultValue={c.budget ? pesos(c.budget).replace('$', '') : ''}
                  placeholder="Sin tope"
                  className="belo-input w-32 shrink-0 text-right tabular-nums sm:w-36"
                />
              </li>
            );
          })}
        </ul>
        <p className={`rounded-2xl p-3 text-sm ${over ? 'bg-belo-error/10 text-belo-error' : 'bg-belo-canvas'}`}>
          Tus topes suman <strong>{pesos(total.toFixed(2))}</strong> de tus <strong>{pesos(monthlyPesos)}</strong> para el
          mes{over ? ': te pasas de lo que cambias a pesos cada mes. Baja algún tope o sube los pesos para el mes.' : '.'}
        </p>
        <button type="submit" className="belo-btn belo-btn-primary">
          Guardar topes
        </button>
      </form>
    </section>
  );
}
