// Tus reglas (H-70, H-71, P2): qué revisa, qué propone, qué siempre pregunta y qué no hace el agente,
// con los números reales de Francisco, y el formulario para cambiarlos. Layout de Mockups estilo ("Reglas IA")
// con la identidad de belo.app (D18). Abajo, el presupuesto, los topes por categoría y las categorías del resumen (D28). Lee de lo que ya está en main (reglas, pagos fijos y tasa de Belo)
// dentro de withDemoState, así cada sesión ve su propia Francisco (D16).
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { getBelo, FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator, franciscoBills, franciscoRules } from '@/lib/orchestrator';
import { describeRules, type RulesView } from '@/lib/rules/describe';
import { EDITABLE, EDITABLE_FIELDS, type EditableField } from '@/lib/rules/edit';
import { canUndo, currentValues, getRules, rulesHistory, TOGGLEABLE } from '@/lib/rules/store';
import { findProfile } from '@/lib/profiles/apply';
import { countPending, getBitacora } from '@/app/panel/bitacora';
import { AGENT_OP_PREFIX } from '@/lib/belo/mock';
import type { Tx } from '@/lib/belo/types';
import { nowIso } from '@/lib/watcher/clock';
import { saveRulesAction, toggleRuleAction, undoRulesAction } from './actions';
import { GoalEta, type GoalEtaProps } from './goal-eta';
import { SaveButton } from './save-button';
import { SplitPreview, type SplitPreviewProps } from './split-preview';
import { CategoryBudgets } from './category-budgets';
import { Categories } from '@/app/resumen/Categories';
import { Flash } from '@/app/resumen/Flash';
import { getDashboard } from '@/lib/dashboard/data';
import { pesos } from '@/lib/dashboard/format';
import type { Dashboard } from '@/lib/dashboard/types';

const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// El último pago en dólares que entró (no una operación del agente), o USD 1.800 si aún no hay (como el chat)
function lastIncomeUsdt(txs: Tx[]): string {
  const last = txs
    .filter((t) => t.direction === 'in' && t.amount.currency === 'USDT' && t.status === 'success' && !t.id.startsWith(AGENT_OP_PREFIX))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  return last?.amount.amount ?? '1800.00';
}

export const dynamic = 'force-dynamic';

// Qué hace cada interruptor, dicho corto y en segunda persona
const TOGGLE_INFO: Record<string, { title: string; text: string }> = {
  income_split: { title: 'Repartir mi pago', text: 'Cuando te llega un pago en dólares, te propongo cuánto va a impuestos, ahorro y el mes.' },
  fx_alert: { title: 'Avisarme si el dólar sube', text: 'Si el dólar pasa del promedio del mes, te aviso para que decidas si cambias.' },
  bill_reminder: { title: 'Recordarme mis pagos', text: 'Un día antes de que venza un pago fijo, te propongo pagarlo.' },
  round_up: { title: 'Redondear mis gastos', text: 'Lo que sobra al redondear cada gasto va a tu sobre de redondeo.' },
  idle_balance: { title: 'Ahorrar la plata quieta', text: 'Si tu saldo no se mueve en unas horas, te propongo pasar una parte a dólares.' },
};

const SECTIONS: { key: keyof RulesView; title: string; icon: 'search' | 'bot' | 'shield' | 'lock' }[] = [
  { key: 'revisa', title: 'Lo que revisa', icon: 'search' },
  { key: 'propone', title: 'Lo que te propone', icon: 'bot' },
  { key: 'pregunta', title: 'Lo que siempre te pregunta', icon: 'shield' },
  { key: 'noHace', title: 'Lo que el agente no hace', icon: 'lock' },
];

// Los campos de saldo ocioso y redondeo van aparte (prendidas desde D31; ceden el lugar a otras propuestas)
const ADVANCED: readonly EditableField[] = ['idleHours', 'idlePercent', 'roundMultiple', 'roundBatchAt'];

// Cuántos cambios recientes se muestran
const HISTORY_SHOWN = 5;

// Para mostrar: "1500000" → "$1.500.000", "22.5" → "22,5 %", horas y horario tal cual
function formatValue(f: EditableField, v: string): string {
  const kind = EDITABLE[f].kind;
  return kind === 'money' ? v.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : kind === 'percent' ? v.replace('.', ',') : v;
}
function describeValue(f: EditableField, v: string): string {
  const kind = EDITABLE[f].kind;
  const text = formatValue(f, v);
  return kind === 'money' ? `$${text}` : kind === 'percent' ? `${text} %` : kind === 'hours' ? `${text} h` : text;
}
// Hora de la demo, en hora de Colombia: "sáb 28 nov, 9:00 a. m."
const when = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

export default async function ReglasPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; deshecho?: string; perfil?: string; catok?: string; caterror?: string; at?: string } & Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const { ok, error, deshecho, perfil, catok, caterror, at } = params;
  // Si viene de "Usar este perfil" (/perfiles), el aviso dice cuál
  const profileName = perfil ? findProfile(perfil)?.name : undefined;
  const { view, values, pending, eta, changes, preview, undoable, dashboard, toggles } = await withDemoState(async () => {
    const orchestrator = getOrchestrator();
    const belo = getBelo();
    // Si Belo no responde la tasa o los movimientos, la pantalla sigue sin esa parte
    const [fx, txs] = await Promise.all([
      belo.getFxRate(FRANCISCO_ID).catch(() => null),
      belo.listTransactions(FRANCISCO_ID).catch(() => null),
    ]);
    // La meta a la que va el ahorro del pago (income_split), si está activa y en dólares
    const split = franciscoRules(FRANCISCO_ID).find((r) => r.type === 'income_split' && r.active);
    const goal = orchestrator
      .envelopes(FRANCISCO_ID)
      .find((e) => e.id === split?.params.saveEnvelopeId && e.kind === 'goal' && e.target !== null && e.currency === 'USDT');
    const eta: GoalEtaProps | null =
      goal && split && txs
        ? {
            name: goal.name,
            target: goal.target!,
            balance: goal.balance,
            income: lastIncomeUsdt(txs),
            savedPercent: split.params.savePercent,
            now: nowIso(),
          }
        : null;
    // Vista previa del próximo pago: necesita la tasa de Belo y el reparto del pago activo
    const preview: Omit<SplitPreviewProps, 'saved'> | null =
      split && fx && txs ? { income: lastIncomeUsdt(txs), rate: fx.copPerUsdt, now: nowIso() } : null;
    return {
      eta,
      preview,
      changes: rulesHistory(FRANCISCO_ID).slice(0, HISTORY_SHOWN),
      undoable: canUndo(FRANCISCO_ID),
      // Interruptores: qué reglas están prendidas ahora
      toggles: TOGGLEABLE.map((type) => ({ type, active: getRules(FRANCISCO_ID).find((r) => r.type === type)?.active ?? false })),
      // Pagos fijos del seed más los que Francisco creó desde el chat ("recuérdame pagar…", D15)
      view: describeRules({
        rules: franciscoRules(FRANCISCO_ID),
        bills: [...franciscoBills(FRANCISCO_ID), ...orchestrator.customBills(FRANCISCO_ID)],
        fx,
      }),
      values: currentValues(FRANCISCO_ID),
      pending: countPending(getBitacora()),
      // D28: presupuesto, topes y categorías del resumen; si el historial no carga, la página sigue sin esa parte
      dashboard: await getDashboard(FRANCISCO_ID).catch((err: unknown): Dashboard | null => {
        console.error('[reglas] resumen', err);
        return null;
      }),
    };
  });
  const thisMonth = dashboard?.months.at(-1);

  // "1500000" → "1.500.000" para mostrar; los porcentajes con coma; horas y horario tal cual
  const shown = (f: EditableField) => {
    // Si guardar falló, se muestra lo que Francisco escribió y no lo guardado (antes se perdía todo)
    const typed = error ? params[`escrito.${f}`] : undefined;
    if (typed !== undefined) return typed;
    const v = values[f];
    return v === undefined ? '' : formatValue(f, v);
  };
  const field = (f: EditableField) => (
    <label key={f} className="block text-sm">
      <span className="font-semibold">{EDITABLE[f].label}</span>
      <input
        name={f}
        // key: con el error cambia el valor inicial, y el input se vuelve a montar para mostrarlo
        key={`${f}-${error ?? ''}`}
        defaultValue={shown(f)}
        inputMode={EDITABLE[f].kind === 'money' ? 'numeric' : EDITABLE[f].kind === 'time' ? 'text' : 'decimal'}
        autoComplete="off"
        className="belo-input mt-1"
      />
    </label>
  );
  const main = EDITABLE_FIELDS.filter((f) => values[f] !== undefined && !ADVANCED.includes(f));
  const advanced = EDITABLE_FIELDS.filter((f) => values[f] !== undefined && ADVANCED.includes(f));

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="reglas" pending={pending} />
        <div className="mx-auto mt-8 max-w-[1280px]">
          <h1 className="belo-display text-5xl text-white sm:text-6xl">
            Tus <span className="text-belo-violet-text">reglas</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-white/70">
            Tú decides qué hace tu agente y con qué números. Nada se mueve sin tu sí.
          </p>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
        <div className="mx-auto grid max-w-[1280px] items-start gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            {SECTIONS.map(({ key, title, icon }) =>
              view[key].length === 0 ? null : (
                <section
                  key={key}
                  className={`belo-card p-6 ${key === 'pregunta' ? '!border-belo-violet/40' : key === 'noHace' ? '!border-belo-error/30' : ''}`}
                  aria-labelledby={`sec-${key}`}
                >
                  <h2 id={`sec-${key}`} className="flex items-center gap-2 text-lg font-bold">
                    <span className="grid size-8 place-items-center rounded-full bg-belo-violet-soft text-belo-violet-text">
                      <Icon name={icon} size={16} />
                    </span>
                    {title}
                  </h2>
                  <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
                    {view[key].map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
              ),
            )}
          </div>

          <div className="space-y-6">
          <section id="interruptores" className="belo-card scroll-mt-6 p-6" aria-labelledby="sec-interruptores">
            <h2 id="sec-interruptores" className="text-xl font-bold">
              Qué hago por ti
            </h2>
            <p className="mt-1 text-sm text-belo-muted">Prende o apaga cada cosa. Igual nada se mueve sin tu sí.</p>
            <ul className="mt-4 divide-y divide-belo-line">
              {toggles.map(({ type, active }) => (
                <li key={type} className="flex items-center justify-between gap-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{TOGGLE_INFO[type]?.title ?? type}</span>
                    <span className="block text-xs text-belo-muted">{TOGGLE_INFO[type]?.text}</span>
                  </span>
                  <form action={toggleRuleAction}>
                    <input type="hidden" name="rule" value={type} />
                    <input type="hidden" name="active" value={active ? '0' : '1'} />
                    <button
                      type="submit"
                      role="switch"
                      aria-checked={active}
                      aria-label={`${TOGGLE_INFO[type]?.title ?? type}: ${active ? 'prendido' : 'apagado'}`}
                      className={`relative h-7 w-12 shrink-0 rounded-full transition ${active ? 'bg-belo-mint' : 'bg-white/15'}`}
                    >
                      <span
                        className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${active ? 'left-6' : 'left-1'}`}
                      />
                    </button>
                  </form>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center gap-2 text-xs text-belo-muted">
              <Icon name="shield" size={14} /> Los topes de seguridad siempre están prendidos.
            </p>
          </section>

          <section id="cambiar" className="belo-card scroll-mt-6 space-y-4 p-6" aria-labelledby="sec-cambiar">
            <h2 id="sec-cambiar" className="text-xl font-bold">
              Cambiar mis reglas
            </h2>
            <p className="text-sm text-belo-muted">
              Cambia solo lo que quieras; lo que dejes igual no se toca. Aplica desde la próxima propuesta.
            </p>
            {error && (
              <p role="alert" className="rounded-2xl border border-belo-error/40 bg-belo-error/10 p-3 text-sm text-belo-error">
                {error}
              </p>
            )}
            {ok !== undefined && !error && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-belo-mint-soft p-3 text-sm font-medium text-belo-mint-ink"
              >
                <span>
                  {ok === '0'
                    ? profileName
                      ? `Tus reglas ya eran las del perfil ${profileName}: no cambié nada.`
                      : 'No cambiaste nada.'
                    : profileName
                      ? `Listo, ahora usas el perfil ${profileName}. Ya ves los números nuevos.`
                      : 'Listo, guardé tus reglas. Ya ves los números nuevos.'}
                </span>
                {ok !== '0' && undoable && (
                  <form action={undoRulesAction}>
                    <button type="submit" className="font-semibold underline underline-offset-2">
                      ¿Te equivocaste? Deshacer
                    </button>
                  </form>
                )}
              </div>
            )}
            {deshecho !== undefined && !error && (
              <p role="status" className="rounded-2xl bg-belo-violet-soft p-3 text-sm font-medium">
                Listo, deshice tu último cambio. Tus reglas quedaron como estaban.
              </p>
            )}
            {/* key: si los valores guardados cambian (guardar o deshacer), el formulario se vuelve a armar con
                ellos; si no, los campos conservan lo que se escribió antes */}
            <form key={JSON.stringify(values)} action={saveRulesAction} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">{main.map(field)}</div>
              {preview && <SplitPreview {...preview} saved={values} />}
              {eta && <GoalEta {...eta} />}
              {advanced.length > 0 && (
                <details className="rounded-2xl border p-4">
                  <summary className="cursor-pointer text-sm font-semibold">
                    Saldo ocioso y redondeo <span className="font-normal text-belo-muted">(activas)</span>
                  </summary>
                  <p className="mt-2 text-xs text-belo-muted">
                    Son sugerencias: solo te escriben si no tienes otra propuesta esperando ni un pago fijo por recordar.
                  </p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">{advanced.map(field)}</div>
                </details>
              )}
              <SaveButton />
            </form>
            <Link href="/chat" className="block text-sm font-semibold text-belo-violet-text">
              Ir al chat →
            </Link>

            <section aria-labelledby="sec-cambios" className="space-y-2 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="sec-cambios" className="text-base font-bold">
                  Tus últimos cambios
                </h3>
                {undoable && (
                  <form action={undoRulesAction}>
                    <button type="submit" className="text-sm font-semibold text-belo-violet-text underline-offset-2 hover:underline">
                      Deshacer el último
                    </button>
                  </form>
                )}
              </div>
              {changes.length === 0 ? (
                <p className="text-sm text-belo-muted">No hay cambios guardados por ahora.</p>
              ) : (
                <ol className="space-y-2 text-sm">
                  {changes.map((set, i) => (
                    <li key={`${set.at}-${i}`} className={`rounded-2xl border p-3 ${set.undone ? 'opacity-60' : ''}`}>
                      <p className="text-xs text-belo-muted">
                        {when.format(new Date(set.at))}
                        {set.kind === 'undo' && <span className="font-semibold text-belo-violet-text"> · Deshiciste</span>}
                        {set.undone && <span> · deshecho</span>}
                      </p>
                      <ul className="mt-1 space-y-0.5">
                        {set.changes.map((c) => (
                          <li key={c.field} className="break-words">
                            {EDITABLE[c.field].label.replace(/ \(%\)$/, '')}:{' '}
                            <span className="tabular-nums text-belo-muted line-through">{describeValue(c.field, c.from)}</span> →{' '}
                            <span className="font-semibold tabular-nums">{describeValue(c.field, c.to)}</span>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              )}
              <p className="text-xs text-belo-muted">
                Aquí queda todo lo que cambias, desde esta página o desde el chat. El agente no cambia tus reglas por su cuenta.
              </p>
            </section>
          </section>
          </div>
        </div>

        {/* D28: todo lo del resumen se cambia aquí también: presupuesto del mes, topes por categoría y categorías */}
        {dashboard && thisMonth && (
          <section id="resumen" className="mx-auto mt-8 max-w-[1280px] scroll-mt-6 space-y-4" aria-labelledby="sec-resumen">
            <div>
              <h2 id="sec-resumen" className="text-2xl font-bold text-belo-ink">
                Tu resumen: presupuesto, topes y categorías
              </h2>
              <p className="mt-1 max-w-2xl text-sm">
                Tu presupuesto del mes son los <strong>Pesos para el mes</strong> de arriba ({pesos(dashboard.budget)}). Aquí lo
                repartes por categoría y cambias las categorías con que se ordenan tus gastos en el{' '}
                <Link href="/resumen" className="font-semibold text-belo-violet-text hover:underline">
                  Resumen
                </Link>{' '}
                y el{' '}
                <Link href="/historial#pagos" className="font-semibold text-belo-violet-text hover:underline">
                  Historial
                </Link>
                . Los topes al día y al mes de arriba son otra cosa: frenan lo que el agente te propone mover.
              </p>
            </div>
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 [&>*]:min-w-0">
              <CategoryBudgets
                key={JSON.stringify(dashboard.categories.map((c) => [c.id, c.budget]))}
                categories={dashboard.categories}
                spent={thisMonth.byCategory}
                monthName={MES_LARGO[Number(thisMonth.key.slice(5, 7)) - 1]}
                monthlyPesos={dashboard.budget}
              />
              <Categories
                categories={dashboard.categories}
                month={thisMonth.byCategory}
                monthKey={thisMonth.key}
                error={caterror}
                returnTo="/reglas"
              />
            </div>
          </section>
        )}
        <SiteFooter />
      </main>
      <Flash ok={catok} error={caterror} at={at} />
    </div>
  );
}
