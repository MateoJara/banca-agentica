// Metas y sobres (Mockups estilo: "Sobres & Metas"): lo que Francisco tiene apartado sobre su saldo, sin cuentas
// nuevas, y cómo crear una meta. Antes vivía dentro del panel; aparte, el panel queda para el saldo, los
// topes y los controles de la demo. Los sobres son etiquetas sobre el saldo (D12): no mueven plata de Belo.
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { formatMoney } from '@/lib/agent/router';
import { getBelo, FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import type { Currency } from '@/contratos';
import { goalDeposits, goalEtaFromPace } from '@/lib/engine/goal-eta';
import { suggestedWeekly } from '@/lib/engine/goals';
import { getOrchestrator } from '@/lib/orchestrator';
import { nowIso } from '@/lib/watcher/clock';
import { countPending, getBitacora } from '@/app/panel/bitacora';
import { remaining } from '@/app/panel/overview';
import { createGoalAction, deleteGoalAction, moveToGoalAction } from '@/app/panel/actions';

export const dynamic = 'force-dynamic';

const cop = (amount: string) => formatMoney({ amount, currency: 'COLt' });
// Cada meta en su moneda: el Ahorro va en dólares (D15), el Viaje en pesos
const money = (amount: string, currency: Currency) => formatMoney({ amount, currency });
const month = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', month: 'long', year: 'numeric' });
// "2027-10" → "octubre de 2027"
const monthName = (ym: string) => month.format(new Date(`${ym}-15T12:00:00-05:00`));

export default async function MetasPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { goals, roundUp, pending, pace, removable } = await withDemoState(async () => {
    const orchestrator = getOrchestrator();
    const envelopes = orchestrator.envelopes(FRANCISCO_ID);
    const log = getBitacora(FRANCISCO_ID);
    const goals = orchestrator.getGoals(FRANCISCO_ID, await getBelo().getBalances(FRANCISCO_ID)); // #21: sin pasar del saldo
    // "A tu ritmo": lo que cada meta recibió en los últimos 30 días (P2, engine/goal-eta)
    const pace = Object.fromEntries(
      goals.map((g) => [
        g.id,
        goalEtaFromPace({ target: g.target, balance: g.saved, deposits: goalDeposits(g.id, log, envelopes), now: nowIso() }),
      ]),
    );
    return {
      goals,
      pace,
      // Solo las metas que creó Francisco se pueden borrar; las de la demo (Ahorro y Viaje) no
      removable: new Set(goals.filter((g) => orchestrator.canRemoveGoal(FRANCISCO_ID, g.id)).map((g) => g.id)),
      roundUp: orchestrator.envelopes(FRANCISCO_ID).find((e) => e.kind === 'round_up'),
      pending: countPending(getBitacora()),
    };
  });
  const weekly = (g: { target: string; saved: string; deadline?: string }) =>
    suggestedWeekly({ target: g.target, balance: g.saved, deadline: g.deadline }, nowIso());

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="metas" pending={pending} />
        <div className="mx-auto mt-8 max-w-[1280px]">
          <p className="belo-eyebrow">Ahorro apartado sobre tu saldo</p>
          <h1 className="belo-display mt-2 text-5xl text-white sm:text-6xl">
            Mis <span className="text-belo-violet-text">metas</span> y sobres
          </h1>
          <p className="mt-2 max-w-xl text-sm text-white/70">
            Cada meta es una etiqueta sobre tu saldo: la plata sigue en tu cuenta de Belo y tú ves cuánto llevas.
          </p>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
        <div className="mx-auto max-w-3xl space-y-6">
          {error && (
            <p role="alert" className="rounded-2xl border border-belo-error/40 bg-belo-error/10 p-4 text-sm text-belo-error">
              {error}
            </p>
          )}
        <section id="metas" className="belo-card scroll-mt-6 p-6" aria-label="Metas y sobres">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet-text">
                <Icon name="flag" size={20} />
              </span>
              <div>
                <h2 className="text-xl font-bold">Mis sobres y metas</h2>
                <p className="text-sm text-belo-muted">Ahorro apartado sobre tu saldo, sin cuentas nuevas.</p>
              </div>
            </div>
            <a href="#nueva-meta" className="belo-btn belo-btn-ghost">
              <Icon name="plus" size={16} /> Nueva meta
            </a>
          </div>
          <div className="mt-5 space-y-4">
            {goals.length === 0 && <p className="text-sm text-belo-muted">Todavía no hay metas.</p>}
            {goals.map((g) => (
              <div key={g.id} className="rounded-2xl border bg-belo-canvas p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">Meta: {g.name}</h3>
                  <span className="belo-chip belo-chip-mint">{g.percent}% alcanzado</span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <p className="text-2xl font-extrabold">
                    {money(g.saved, g.currency)}{' '}
                    <span className="text-sm font-medium text-belo-muted">/ {money(g.target, g.currency)}</span>
                  </p>
                  <p className="text-sm font-semibold text-belo-mint-ink">Faltan {money(remaining(g.target, g.saved), g.currency)}</p>
                </div>
                <div className="belo-bar mt-2">
                  <span style={{ width: `${Math.max(g.percent, g.percent > 0 ? 3 : 0)}%` }} />
                </div>
                {pace[g.id] && (
                  <p className="mt-3 text-xs text-belo-muted">
                    A tu ritmo de los últimos 30 días ({money(pace[g.id]!.perMonth, g.currency)} al mes) llegas en{' '}
                    <span className="font-semibold text-belo-violet-text">
                      {pace[g.id]!.months} {pace[g.id]!.months === 1 ? 'mes' : 'meses'}: {monthName(pace[g.id]!.arrives)}
                    </span>
                    .
                  </p>
                )}
                {g.deadline && (
                  <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-belo-muted">
                    <span>Estimado: {month.format(new Date(`${g.deadline}T12:00:00-05:00`))}</span>
                    {weekly(g) && (
                      <span className="font-semibold text-belo-violet-text">Aporte sugerido: {cop(weekly(g)!)}/semana</span>
                    )}
                  </p>
                )}
                {removable.has(g.id) && (
                  // Dos pasos sin JavaScript: abrir y confirmar. No mueve plata (la meta es una etiqueta)
                  <details className="mt-3 text-xs">
                    <summary className="cursor-pointer text-belo-faint hover:text-belo-ink">Borrar meta</summary>
                    <form action={deleteGoalAction} className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="goalId" value={g.id} />
                      <input type="hidden" name="returnTo" value="/metas" />
                      <span className="text-belo-muted">Tu plata sigue igual en Belo.</span>
                      <button type="submit" className="belo-btn belo-btn-danger !py-1 !text-xs">
                        Sí, borrar {g.name}
                      </button>
                    </form>
                  </details>
                )}
              </div>
            ))}
            {roundUp && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-belo-canvas p-4">
                <div>
                  <h3 className="flex items-center gap-2 font-bold">
                    Sobre: Redondeo diario <span className="belo-chip">Microahorro</span>
                  </h3>
                  <p className="text-sm text-belo-muted">Lo que sobra al redondear tus pagos.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-2xl font-extrabold">{cop(roundUp.balance)}</p>
                  {Number(roundUp.balance) > 0 && goals[0] && (
                    <form action={moveToGoalAction} className="flex items-center gap-2">
                      <input type="hidden" name="fromId" value={roundUp.id} />
                    <input type="hidden" name="returnTo" value="/metas" />
                      {goals.length > 1 ? (
                        <select name="toId" aria-label="Meta de destino" className="belo-input !w-auto !rounded-full !py-1.5">
                          {goals.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input type="hidden" name="toId" value={goals[0].id} />
                      )}
                      <button type="submit" className="belo-btn belo-btn-primary !py-1.5">
                        Transferir {goals.length > 1 ? 'a la meta' : `a ${goals[0].name}`}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>

          <form
            id="nueva-meta"
            action={createGoalAction}
            className="mt-5 scroll-mt-6 space-y-3 rounded-2xl border border-dashed p-4"
            aria-label="Nueva meta"
          >
            <input type="hidden" name="returnTo" value="/metas" />
            <h3 className="font-bold">Nueva meta</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">
                <span className="font-semibold">Nombre</span>
                <input name="name" required maxLength={40} placeholder="Moto" className="belo-input mt-1" />
              </label>
              <label className="text-sm">
                <span className="font-semibold">Objetivo (pesos)</span>
                <input name="target" required inputMode="numeric" placeholder="4000000" className="belo-input mt-1" />
              </label>
              <label className="text-sm">
                <span className="font-semibold">Fecha estimada</span>
                <input name="deadline" type="date" className="belo-input mt-1" />
              </label>
            </div>
            <button type="submit" className="belo-btn belo-btn-primary">
              <Icon name="plus" size={16} /> Crear meta
            </button>
          </form>
        </section>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
