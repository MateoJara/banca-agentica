// H-70 Tus reglas: qué revisa, qué propone, qué siempre pregunta y qué no hace el agente, con los
// números reales de Laura. Solo lectura. Lee de lo que ya está en main (reglas, pagos fijos y tasa de
// Belo) dentro de withDemoState, así cada sesión ve su propia Laura (D16).
import Link from 'next/link';
import { getBelo, LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator, lauraBills, lauraRules } from '@/lib/orchestrator';
import { describeRules, type RulesView } from '@/lib/rules/describe';
import { EDITABLE, EDITABLE_FIELDS, type EditableField } from '@/lib/rules/edit';
import { currentValues } from '@/lib/rules/store';
import { saveRulesAction } from './actions';

export const dynamic = 'force-dynamic';

const SECTIONS: { key: keyof RulesView; title: string; tone: string }[] = [
  { key: 'revisa', title: 'Lo que revisa', tone: 'border-black/15 dark:border-white/20' },
  { key: 'propone', title: 'Lo que te propone', tone: 'border-black/15 dark:border-white/20' },
  { key: 'pregunta', title: 'Lo que siempre te pregunta', tone: 'border-blue-600/40 bg-blue-600/5' },
  { key: 'noHace', title: 'Lo que el agente no hace', tone: 'border-red-600/40 bg-red-600/5' },
];

const input = 'w-full rounded border bg-transparent px-3 py-2 text-sm';

export default async function ReglasPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const { view, values } = await withDemoState(async () => {
    // Si Belo no responde la tasa, la pantalla sigue sin esa línea
    const fx = await getBelo()
      .getFxRate(LAURA_ID)
      .catch(() => null);
    return {
      // Pagos fijos del seed más los que Laura creó desde el chat ("recuérdame pagar…", D15)
      view: describeRules({
        rules: lauraRules(LAURA_ID),
        bills: [...lauraBills(LAURA_ID), ...getOrchestrator().customBills(LAURA_ID)],
        fx,
      }),
      values: currentValues(LAURA_ID),
    };
  });
  // "1500000" → "1.500.000" para mostrar; los porcentajes con coma
  const shown = (f: EditableField) => {
    const v = values[f];
    if (v === undefined) return '';
    return EDITABLE[f].kind === 'money' ? v.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : v.replace('.', ',');
  };

  return (
    <main className="mx-auto max-w-md space-y-5 p-5 font-sans">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide opacity-60">Laura · agente de ahorro</p>
        <h1 className="text-2xl font-semibold">Tus reglas</h1>
        <p className="text-sm opacity-80">
          Esto es lo que tu agente hace con tu plata, con tus números de hoy. Nada se mueve sin que lo apruebes en Belo.
        </p>
      </header>

      {SECTIONS.map(({ key, title, tone }) =>
        view[key].length === 0 ? null : (
          <section key={key} className={`space-y-2 rounded-lg border p-4 ${tone}`} aria-labelledby={`sec-${key}`}>
            <h2 id={`sec-${key}`} className="font-semibold">
              {title}
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
              {view[key].map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ),
      )}

      <section id="cambiar" className="space-y-3 rounded-lg border p-4" aria-labelledby="sec-cambiar">
        <h2 id="sec-cambiar" className="font-semibold">
          Cambiar mis reglas
        </h2>
        <p className="text-sm opacity-80">
          Cambia solo lo que quieras; lo que dejes igual no se toca. Aplica desde la próxima propuesta.
        </p>
        {error && (
          <p role="alert" className="rounded border border-red-500 bg-red-500/10 p-3 text-sm">
            {error}
          </p>
        )}
        {ok !== undefined && !error && (
          <p role="status" className="rounded border border-green-600 bg-green-600/10 p-3 text-sm">
            {ok === '0' ? 'No cambiaste nada.' : 'Listo, guardé tus reglas. Arriba ya ves los números nuevos.'}
          </p>
        )}
        <form action={saveRulesAction} className="space-y-3">
          {EDITABLE_FIELDS.filter((f) => values[f] !== undefined).map((f) => (
            <label key={f} className="block space-y-1 text-sm">
              <span className="font-medium">{EDITABLE[f].label}</span>
              <input
                name={f}
                defaultValue={shown(f)}
                inputMode={EDITABLE[f].kind === 'money' ? 'numeric' : 'decimal'}
                autoComplete="off"
                className={input}
              />
            </label>
          ))}
          <button
            type="submit"
            className="w-full rounded bg-black px-4 py-3 text-sm font-semibold text-white hover:opacity-90 dark:bg-white dark:text-black"
          >
            Guardar
          </button>
        </form>
      </section>

      <Link href="/chat" className="block text-center text-sm underline">
        Ir al chat
      </Link>
    </main>
  );
}
