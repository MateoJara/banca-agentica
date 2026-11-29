// Panel (H-50, H-24, H-40, H-41). Layout de Mockups estilo/panel_principal_belo_ahorro_ia_editorial:
// banda oscura con los controles de la demo, tres tarjetas de resumen, metas y reglas a la izquierda,
// bitácora a la derecha. Todo sale de datos reales de la demo; lo que no existe todavía no se dibuja.
import Link from 'next/link';
import type { WatchEvent } from '@/contratos';
import { formatMoney } from '@/lib/agent/router';
import { suggestedWeekly } from '@/lib/engine/goals';
import { withDemoState } from '@/lib/db/demo-state';
import { SAMPLE_INVOICES } from '@/lib/invoices/history';
import { getOrchestrator, lauraBills, lauraRules } from '@/lib/orchestrator';
import { describeRules } from '@/lib/rules/describe';
import { LAURA_ID } from '@/lib/belo';
import { nowIso } from '@/lib/watcher/clock';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { advanceAction, createGoalAction, dollarRateAction, moveToGoalAction, resetAction, simulateAction } from './actions';
import { countPending, getBitacora, PENDING_STATUSES } from './bitacora';
import { getDemoSnapshot } from './demo';
import { InvoiceForm } from './InvoiceForm';
import { hora, LogRow } from './LogRow';
import { annualRate, capsUsage, remaining } from './overview';

// El estado cambia con cada botón
export const dynamic = 'force-dynamic';

function describeEvent(e: WatchEvent): string {
  switch (e.kind) {
    case 'expense_detected':
      return `Gasto de ${formatMoney(e.amount)} · ${hora.format(new Date(e.at))}`;
    case 'income_detected':
      return `Ingreso de ${formatMoney(e.amount)} · ${hora.format(new Date(e.at))}`;
    case 'idle_balance':
      return `Saldo quieto: ${formatMoney(e.available)} sin movimiento desde ${hora.format(new Date(e.idleSince))}`;
    case 'fx_rate':
      return `Dólar a ${formatMoney({ amount: e.copPerUsdt, currency: 'COLt' })} (promedio ${formatMoney({ amount: e.avg30d, currency: 'COLt' })}) · ${hora.format(new Date(e.at))}`;
    case 'round_up_batch':
      return `Lote de redondeo del día · ${hora.format(new Date(e.at))}`;
  }
}

const FILTERS = [
  { key: 'todas', label: 'Todas', match: () => true },
  { key: 'pendientes', label: 'Pendientes', match: (s: string) => (PENDING_STATUSES as readonly string[]).includes(s) },
  { key: 'aprobadas', label: 'Aprobadas', match: (s: string) => s === 'success' },
] as const;

const cop = (amount: string) => formatMoney({ amount, currency: 'COLt' });

export default async function PanelPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; f?: string }>;
}) {
  const { error, f } = await searchParams;
  const filter = FILTERS.find((x) => x.key === f) ?? FILTERS[0];

  // Lee el estado compartido (D11): lo mismo que ven el chat, WhatsApp y /aprobar
  const { snap, log, goals, roundUp, bills } = await withDemoState(async () => {
    const orchestrator = getOrchestrator();
    return {
      snap: await getDemoSnapshot(),
      log: getBitacora(),
      goals: orchestrator.getGoals(LAURA_ID),
      roundUp: orchestrator.envelopes(LAURA_ID).find((e) => e.kind === 'round_up'),
      // Pagos fijos del seed más los que Laura creó desde el chat (D15)
      bills: [...lauraBills(LAURA_ID), ...orchestrator.customBills(LAURA_ID)],
    };
  });

  const rules = lauraRules(LAURA_ID);
  // El colchón sirve aunque la regla de saldo ocioso esté apagada (D15)
  const cushion = rules.find((r) => r.type === 'idle_balance')?.params.cushion;
  const rulesView = describeRules({ rules, bills, fx: snap.fx });
  const caps = capsUsage(rules, log, nowIso());
  const coltBalance = snap.balances.find((b) => b.currency === 'COLt');
  const usdtBalance = snap.balances.find((b) => b.currency === 'USDT');
  const month = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', month: 'long', year: 'numeric' });
  const weekly = (g: { target: string; saved: string; deadline?: string }) =>
    suggestedWeekly({ target: g.target, balance: g.saved, deadline: g.deadline }, snap.clock);
  const shownLog = log.filter(({ proposal: p, operation: op }) => filter.match(op?.status ?? p.status));

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      {/* Banda oscura: navegación y controles de la demo */}
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-8 pt-4">
        <SiteNav active="panel" pending={countPending(log)} />
        <div className="mx-auto mt-8 flex max-w-[1280px] flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="belo-label flex items-center gap-2 text-belo-mint">
              <span className="size-2 animate-pulse rounded-full bg-belo-mint" /> Modo demostración · en vivo
            </p>
            <h1 className="belo-display mt-2 text-5xl text-white sm:text-6xl">
              Simulador de <span className="text-belo-mint">reglas</span> y eventos
            </h1>
            <p className="mt-2 text-sm text-white/70">
              Mueve el reloj, simula un gasto o un ingreso y mira cómo reacciona el agente. Laura · Belo simulado.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="belo-chip belo-chip-dark !px-3 !py-1.5 !text-xs">
                <Icon name="clock" size={14} />
                <span className="belo-label text-[10px] text-white/60">Hora simulada</span>
                <span className="font-mono text-sm" data-testid="clock">
                  {hora.format(new Date(snap.clock))}
                </span>
              </span>
              {[1, 4, 24].map((h) => (
                <form key={h} action={advanceAction}>
                  <input type="hidden" name="hours" value={h} />
                  <button type="submit" className={`belo-btn ${h === 4 ? 'belo-btn-primary' : 'belo-btn-on-dark'}`}>
                    <Icon name="forward" size={16} /> +{h} h reloj
                  </button>
                </form>
              ))}
              <form action={resetAction}>
                <button type="submit" className="belo-btn belo-btn-danger">
                  <Icon name="refresh" size={16} /> Reiniciar demo
                </button>
              </form>
            </div>
            <form action={simulateAction} className="flex flex-wrap items-center justify-end gap-2">
              <select name="kind" aria-label="Tipo" className="belo-input !w-auto !rounded-full !border-white/15 !bg-white/10 !py-2 text-white">
                <option value="expense" className="text-black">Simular gasto</option>
                <option value="income" className="text-black">Simular ingreso</option>
              </select>
              <select name="currency" aria-label="Moneda" className="belo-input !w-auto !rounded-full !border-white/15 !bg-white/10 !py-2 text-white">
                <option value="COLt" className="text-black">Pesos</option>
                <option value="USDT" className="text-black">Dólares (USDT)</option>
              </select>
              <input
                name="amount"
                inputMode="decimal"
                required
                placeholder="45000"
                aria-label="Monto"
                className="belo-input !w-32 !rounded-full !border-white/15 !bg-white/10 !py-2 font-mono text-white placeholder:text-white/40"
              />
              <input
                name="description"
                maxLength={60}
                placeholder="Descripción (opcional)"
                aria-label="Descripción"
                className="belo-input !w-52 !rounded-full !border-white/15 !bg-white/10 !py-2 text-white placeholder:text-white/40"
              />
              <button type="submit" className="belo-btn belo-btn-white">
                Simular
              </button>
            </form>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="belo-chip belo-chip-dark !px-3 !py-1.5 !text-xs" data-testid="fx">
                1 USDT = <span className="font-mono">{formatMoney({ amount: snap.fx.copPerUsdt, currency: 'COLt' })}</span>
                <span className="text-white/60"> · promedio {formatMoney({ amount: snap.fx.avg30d, currency: 'COLt' })}</span>
              </span>
              {['3900', '4000', '4100', '4200'].map((r) => (
                <form key={r} action={dollarRateAction}>
                  <input type="hidden" name="rate" value={r} />
                  <button type="submit" className="belo-btn belo-btn-on-dark !px-3 !py-1.5">
                    {formatMoney({ amount: r, currency: 'COLt' })}
                  </button>
                </form>
              ))}
              <form action={dollarRateAction} className="flex items-center gap-2">
                <input
                  name="rate"
                  inputMode="decimal"
                  required
                  placeholder="4150"
                  aria-label="Pesos por dólar"
                  className="belo-input !w-24 !rounded-full !border-white/15 !bg-white/10 !py-1.5 font-mono text-white placeholder:text-white/40"
                />
                <button type="submit" className="belo-btn belo-btn-white !py-1.5">
                  Mover el dólar
                </button>
              </form>
            </div>
          </div>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-14">
        <div className="mx-auto max-w-[1280px] space-y-6">
          {error && (
            <p role="alert" className="rounded-2xl border border-belo-error/40 bg-belo-error/10 p-4 text-sm text-belo-error">
              {error}
            </p>
          )}

          {/* Resumen */}
          <section aria-label="Resumen" className="grid gap-4 lg:grid-cols-3">
            <article className="belo-feature rounded-3xl p-6">
              <div className="flex items-start justify-between">
                <p className="belo-label text-white/70">Saldo total en Belo</p>
                <span className="grid size-9 place-items-center rounded-full bg-white/10">
                  <Icon name="wallet" size={18} />
                </span>
              </div>
              <p className="mt-3 text-5xl font-extrabold tracking-tight">
                {coltBalance ? cop(coltBalance.available) : '—'} <span className="text-lg font-semibold text-white/60">COP</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {coltBalance && (
                  <span className="belo-chip belo-chip-dark">
                    <Icon name="trend" size={13} /> COLt {annualRate(coltBalance.yield.rate)}
                  </span>
                )}
                {usdtBalance && (
                  <span className="belo-chip belo-chip-dark">
                    {formatMoney({ amount: usdtBalance.available, currency: 'USDT' })}
                  </span>
                )}
              </div>
              {coltBalance && (
                <p className="mt-4 border-t border-white/10 pt-3 text-sm text-white/70">
                  Rendimiento acumulado: <strong className="text-belo-mint">{cop(coltBalance.earned)}</strong>
                </p>
              )}
            </article>

            <article className="belo-card p-6">
              <div className="flex items-start justify-between">
                <p className="belo-label text-belo-muted">Colchón protegido</p>
                <span className="grid size-9 place-items-center rounded-full bg-belo-mint-soft text-belo-mint-ink">
                  <Icon name="shield" size={18} />
                </span>
              </div>
              <p className="mt-3 text-5xl font-extrabold tracking-tight">
                {cushion ? cop(cushion) : '—'} <span className="text-lg font-semibold text-belo-muted">COP</span>
              </p>
              <span className="belo-chip mt-3">
                <Icon name="lock" size={13} /> Intocable por las reglas
              </span>
              <p className="mt-4 border-t pt-3 text-sm text-belo-muted">
                El agente nunca propone mover plata por debajo de este saldo.
              </p>
            </article>

            <article className="belo-card p-6">
              <div className="flex items-start justify-between">
                <p className="belo-label text-belo-muted">Topes de seguridad</p>
                <span className="belo-chip belo-chip-mint">
                  <Icon name="shield" size={13} /> Activos
                </span>
              </div>
              <div className="mt-4 space-y-4">
                {(
                  [
                    ['Límite diario', caps.daily],
                    ['Límite mensual', caps.monthly],
                  ] as const
                ).map(([label, u]) => (
                  <div key={label}>
                    <div className="flex justify-between text-sm">
                      <span className="text-belo-muted">{label}</span>
                      <span className="font-semibold">
                        {cop(u.used)} / {cop(u.limit)} <span className="text-belo-violet">({u.percent}%)</span>
                      </span>
                    </div>
                    <div className="belo-bar mt-1.5">
                      <span style={{ width: `${Math.max(u.percent, u.percent > 0 ? 3 : 0)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 border-t pt-3 text-sm text-belo-muted">
                Cuentan lo aprobado y lo que espera aprobación. Se reinician a las 00:00 (hora Colombia).
              </p>
            </article>
          </section>

          <div className="grid items-start gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {/* Metas y sobres */}
              <section id="metas" className="belo-card scroll-mt-6 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet">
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
                          {cop(g.saved)} <span className="text-sm font-medium text-belo-muted">/ {cop(g.target)}</span>
                        </p>
                        <p className="text-sm font-semibold text-belo-mint-ink">Faltan {cop(remaining(g.target, g.saved))}</p>
                      </div>
                      <div className="belo-bar mt-2">
                        <span style={{ width: `${Math.max(g.percent, g.percent > 0 ? 3 : 0)}%` }} />
                      </div>
                      {g.deadline && (
                        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-belo-muted">
                          <span>Estimado: {month.format(new Date(`${g.deadline}T12:00:00-05:00`))}</span>
                          {weekly(g) && (
                            <span className="font-semibold text-belo-violet">Aporte sugerido: {cop(weekly(g)!)}/semana</span>
                          )}
                        </p>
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

              {/* Reglas */}
              <section id="reglas" className="belo-card scroll-mt-6 p-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet">
                      <Icon name="bot" size={20} />
                    </span>
                    <div>
                      <h2 className="text-xl font-bold">Reglas activas del agente</h2>
                      <p className="text-sm text-belo-muted">Lo que el agente puede proponer, con tus límites.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="belo-chip belo-chip-mint">{rulesView.propone.length} activas</span>
                    <Link href="/reglas" className="belo-btn belo-btn-ghost !py-1.5">
                      Editar reglas
                    </Link>
                  </div>
                </div>
                <div className="mt-5 space-y-3">
                  {rulesView.propone.length === 0 && (
                    <p className="text-sm text-belo-muted">Ninguna regla activa propone movimientos ahora mismo.</p>
                  )}
                  {rulesView.propone.map((line) => (
                    <div key={line} className="flex gap-3 rounded-2xl border bg-belo-canvas p-4">
                      <span className="belo-chip belo-chip-mint h-fit shrink-0">
                        <span className="size-1.5 rounded-full bg-belo-mint-ink" /> Activa
                      </span>
                      <p className="text-sm">{line}</p>
                    </div>
                  ))}
                  {rulesView.pregunta.length > 0 && (
                    <ul className="list-disc space-y-1 pl-5 text-sm text-belo-muted">
                      {rulesView.pregunta.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className="mt-3 rounded-2xl bg-belo-violet-soft p-3 text-sm text-belo-muted">
                  Los topes de arriba aplican a todas las reglas. Nada se mueve sin tu aprobación en Belo.
                </p>
              </section>

              <InvoiceForm samples={SAMPLE_INVOICES} />
            </div>

            <div className="space-y-6 lg:col-span-5">
              {/* Bitácora */}
              <section id="historial" className="belo-card scroll-mt-6 p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-xl font-bold">
                    <Icon name="history" size={20} className="text-belo-violet" /> Bitácora de operaciones
                  </h2>
                  <span className="belo-chip belo-chip-mint">
                    <span className="size-1.5 rounded-full bg-belo-mint-ink" /> Auditoría en vivo
                  </span>
                </div>
                <Link href="/historial" className="mt-3 inline-block text-sm font-semibold text-belo-violet">
                  Ver el historial completo y exportar →
                </Link>
                <div className="mt-4 grid grid-cols-3 gap-1 rounded-full bg-belo-canvas p-1 text-center text-sm font-semibold">
                  {FILTERS.map((x) => (
                    <Link
                      key={x.key}
                      href={`/panel?f=${x.key}#historial`}
                      className={`rounded-full py-1.5 ${x.key === filter.key ? 'bg-belo-violet text-white' : 'text-belo-muted hover:text-belo-ink'}`}
                    >
                      {x.label}
                    </Link>
                  ))}
                </div>

                {shownLog.length === 0 ? (
                  <p className="mt-4 text-sm text-belo-muted">
                    {log.length === 0 ? 'Todavía no hay propuestas ni operaciones.' : 'No hay operaciones en este filtro.'}
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3" data-testid="bitacora">
                    {shownLog.map((entry) => (
                      <LogRow key={entry.proposal.id} entry={entry} />
                    ))}
                  </ul>
                )}
              </section>

              {/* Vigía */}
              <section className="belo-card p-6">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                  <Icon name="bell" size={20} className="text-belo-violet" /> Lo que detectó el vigía
                </h2>
                {snap.events.length === 0 ? (
                  <p className="mt-3 text-sm text-belo-muted">Nada todavía. Simula un movimiento o adelanta el reloj.</p>
                ) : (
                  <ul className="mt-3 divide-y text-sm" data-testid="events">
                    {snap.events.map((e, i) => (
                      <li key={i} className="py-2.5">
                        {describeEvent(e)}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Movimientos */}
              <section className="belo-card p-6">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                  <Icon name="receipt" size={20} className="text-belo-violet" /> Movimientos
                </h2>
                <ul className="mt-3 divide-y">
                  {snap.transactions.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{t.description ?? t.counterparty ?? t.type}</p>
                        <p className="text-xs text-belo-muted">
                          {hora.format(new Date(t.at))}
                          {t.id.startsWith('sim-') && ' · simulado'}
                        </p>
                      </div>
                      <span className={`shrink-0 font-bold ${t.direction === 'in' ? 'text-belo-mint-ink' : ''}`}>
                        {t.direction === 'in' ? '+' : '−'}
                        {formatMoney(t.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
