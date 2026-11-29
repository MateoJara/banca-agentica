// Panel (H-50, H-24, H-40, H-41). Layout de Mockups estilo/panel_principal_belo_ahorro_ia_editorial:
// banda oscura con los controles de la demo, tres tarjetas de resumen, metas y reglas a la izquierda,
// bitácora a la derecha. Todo sale de datos reales de la demo; lo que no existe todavía no se dibuja.
import Link from 'next/link';
import { formatMoney } from '@/lib/agent/router';
import { withDemoState } from '@/lib/db/demo-state';
import { SAMPLE_INVOICES } from '@/lib/invoices/history';
import { getOrchestrator, franciscoBills, franciscoRules } from '@/lib/orchestrator';
import { describeRules } from '@/lib/rules/describe';
import { FRANCISCO_ID } from '@/lib/belo';
import { nowIso } from '@/lib/watcher/clock';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { advanceAction, dollarRateAction, resetAction, simulateAction } from './actions';
import { countPending, getBitacora, PENDING_STATUSES } from './bitacora';
import { getDemoSnapshot } from './demo';
import { InvoiceForm } from './InvoiceForm';
import { hora, LogRow } from './LogRow';
import { annualRate, capsUsage, describeEvent, totalInCop } from './overview';

// El estado cambia con cada botón
export const dynamic = 'force-dynamic';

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
  const { snap, log, goals, bills } = await withDemoState(async () => {
    const orchestrator = getOrchestrator();
    const snap = await getDemoSnapshot();
    return {
      snap,
      log: getBitacora(),
      goals: orchestrator.getGoals(FRANCISCO_ID, snap.balances), // #21: sin pasar del saldo
      // Pagos fijos del seed más los que Francisco creó desde el chat (D15)
      bills: [...franciscoBills(FRANCISCO_ID), ...orchestrator.customBills(FRANCISCO_ID)],
    };
  });

  const rules = franciscoRules(FRANCISCO_ID);
  // El colchón sirve aunque la regla de saldo ocioso esté apagada (D15)
  const cushion = rules.find((r) => r.type === 'idle_balance')?.params.cushion;
  const rulesView = describeRules({ rules, bills, fx: snap.fx });
  const caps = capsUsage(rules, log, nowIso());
  const coltBalance = snap.balances.find((b) => b.currency === 'COLt');
  const usdtBalance = snap.balances.find((b) => b.currency === 'USDT');
  const shownLog = log.filter(({ proposal: p, operation: op }) => filter.match(op?.status ?? p.status));

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      {/* Banda oscura: navegación y título. Los controles de la demo van en tarjetas, abajo */}
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="panel" pending={countPending(log)} />
        <div className="mx-auto mt-8 max-w-[1280px]">
          <h1 className="belo-display text-5xl text-white sm:text-6xl">
            ¡Hola, <span className="text-belo-violet-text">Francisco</span>!
          </h1>
          <p className="mt-2 max-w-xl text-sm text-white/70">
            Así va tu plata hoy. Abajo puedes adelantar el reloj o simular un gasto para ver qué hace tu agente.
          </p>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
        <div className="mx-auto max-w-[1280px] space-y-6">
          {error && (
            <p role="alert" className="rounded-2xl border border-belo-error/40 bg-belo-error/10 p-4 text-sm text-belo-error">
              {error}
            </p>
          )}

          {/* Controles: tres tarjetas, cada una con una sola cosa */}
          <section aria-label="Controles" className="grid gap-4 lg:grid-cols-3">
            {/* Reloj */}
            <article className="belo-card flex flex-col p-6">
              <p className="belo-label flex items-center gap-1.5 text-belo-muted">
                <Icon name="clock" size={14} /> Hora simulada
              </p>
              <p className="mt-2 font-mono text-2xl font-bold leading-tight" data-testid="clock">
                {hora.format(new Date(snap.clock))}
              </p>
              <p className="mt-1 text-xs text-belo-muted">Adelántala para que el agente revise, avise y venzan las propuestas.</p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[1, 4, 24].map((h) => (
                  <form key={h} action={advanceAction}>
                    <input type="hidden" name="hours" value={h} />
                    <button type="submit" className={`belo-btn w-full ${h === 4 ? 'belo-btn-primary' : 'belo-btn-ghost'}`}>
                      +{h} h
                    </button>
                  </form>
                ))}
              </div>
              <form action={resetAction} className="mt-auto pt-5">
                <button type="submit" className="belo-btn belo-btn-ghost w-full !border-belo-error/40 text-belo-error">
                  <Icon name="refresh" size={15} /> Reiniciar todo
                </button>
                <p className="mt-1.5 text-center text-xs text-belo-muted">Vuelve saldos, reloj, chat y propuestas al inicio.</p>
              </form>
            </article>

            {/* Simular un movimiento */}
            <article className="belo-card p-6">
              <p className="belo-label text-belo-muted">Simular un movimiento</p>
              <p className="mt-1 text-xs text-belo-muted">Como si te llegara o pagaras algo en Belo. Mira qué te dice tu agente en el chat.</p>
              <form action={simulateAction} className="mt-3 space-y-3">
                <fieldset className="grid grid-cols-2 gap-1 rounded-full bg-belo-canvas p-1 text-center text-sm font-semibold">
                  <legend className="sr-only">Tipo</legend>
                  {[
                    ['expense', 'Gasto'],
                    ['income', 'Ingreso'],
                  ].map(([v, label]) => (
                    <label key={v} className="cursor-pointer">
                      <input type="radio" name="kind" value={v} defaultChecked={v === 'expense'} className="peer sr-only" />
                      <span className="block rounded-full py-1.5 text-belo-muted peer-checked:bg-belo-violet peer-checked:text-white">
                        {label}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <input
                    name="amount"
                    inputMode="decimal"
                    required
                    placeholder="Monto, por ejemplo 45000"
                    aria-label="Monto"
                    className="belo-input font-mono"
                  />
                  <select name="currency" aria-label="Moneda" className="belo-input !w-auto">
                    <option value="COLt">Pesos</option>
                    <option value="USDT">Dólares</option>
                  </select>
                </div>
                <input name="description" maxLength={60} placeholder="Descripción (opcional)" aria-label="Descripción" className="belo-input" />
                <button type="submit" className="belo-btn belo-btn-primary w-full">
                  Simular
                </button>
              </form>
            </article>

            {/* Dólar */}
            <article className="belo-card p-6" data-testid="fx">
              <p className="belo-label text-belo-muted">Dólar</p>
              <p className="mt-2 text-2xl font-bold leading-tight">
                1 USDT = <span className="font-mono">{formatMoney({ amount: snap.fx.copPerUsdt, currency: 'COLt' })}</span>
              </p>
              <p className="mt-1 text-xs text-belo-muted">
                Promedio del mes {formatMoney({ amount: snap.fx.avg30d, currency: 'COLt' })}. Súbelo para ver la alerta de tasa.
              </p>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {['3900', '4000', '4100', '4200'].map((r) => (
                  <form key={r} action={dollarRateAction}>
                    <input type="hidden" name="rate" value={r} />
                    <button type="submit" className="belo-btn belo-btn-ghost w-full !px-1">
                      {formatMoney({ amount: r, currency: 'COLt' })}
                    </button>
                  </form>
                ))}
              </div>
              <form action={dollarRateAction} className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                <input
                  name="rate"
                  inputMode="decimal"
                  required
                  placeholder="Otro valor, ej. 4150"
                  aria-label="Pesos por dólar"
                  className="belo-input font-mono"
                />
                <button type="submit" className="belo-btn belo-btn-primary">
                  Mover
                </button>
              </form>
            </article>
          </section>

          {/* Resumen */}
          <section aria-label="Resumen" className="grid gap-4 lg:grid-cols-3">
            <article className="belo-feature rounded-3xl p-6">
              <div className="flex items-start justify-between">
                <p className="belo-label text-white/70">Saldo total en Belo</p>
                <span className="grid size-9 place-items-center rounded-full bg-white/10">
                  <Icon name="wallet" size={18} />
                </span>
              </div>
              {/* Total de verdad: pesos más dólares a la tasa del momento (antes solo mostraba los pesos) */}
              <p className="mt-3 text-5xl font-extrabold tracking-tight" data-testid="total-cop">
                {snap.balances.length > 0 ? cop(totalInCop(snap.balances, snap.fx.copPerUsdt)) : '—'}{' '}
                <span className="text-lg font-semibold text-white/60">COP</span>
              </p>
              <p className="mt-1 text-sm text-white/70" data-testid="total-breakdown">
                {coltBalance && <>Pesos {cop(coltBalance.available)}</>}
                {coltBalance && usdtBalance && ' · '}
                {usdtBalance && (
                  <>
                    {formatMoney({ amount: usdtBalance.available, currency: 'USDT' })} ≈{' '}
                    {cop(totalInCop([usdtBalance], snap.fx.copPerUsdt))}
                  </>
                )}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {coltBalance && (
                  <span className="belo-chip belo-chip-dark">
                    <Icon name="trend" size={13} /> COLt {annualRate(coltBalance.yield.rate)}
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
                        {cop(u.used)} / {cop(u.limit)} <span className="text-belo-violet-text">({u.percent}%)</span>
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

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {/* Metas: resumen; el detalle y crear una meta están en /metas */}
              <section id="metas" className="belo-card scroll-mt-6 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet-text">
                      <Icon name="flag" size={20} />
                    </span>
                    <h2 className="text-xl font-bold">Mis metas</h2>
                  </div>
                  <Link href="/metas" className="belo-btn belo-btn-ghost !py-1.5">
                    Ver y crear metas →
                  </Link>
                </div>
                <div className="mt-4 space-y-3">
                  {goals.length === 0 && <p className="text-sm text-belo-muted">Todavía no hay metas.</p>}
                  {goals.map((g) => (
                    <div key={g.id}>
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="font-semibold">{g.name}</span>
                        <span className="text-belo-muted">
                          {/* Cada meta en su moneda: el Ahorro va en dólares (antes salía "$100 de $5.000") */}
                          {formatMoney({ amount: g.saved, currency: g.currency })} de{' '}
                          {formatMoney({ amount: g.target, currency: g.currency })} <span className="font-semibold text-belo-violet-text">({g.percent}%)</span>
                        </span>
                      </div>
                      <div className="belo-bar mt-1.5">
                        <span style={{ width: `${Math.max(g.percent, g.percent > 0 ? 3 : 0)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Reglas */}
              <section id="reglas" className="belo-card scroll-mt-6 p-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet-text">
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
                    <Icon name="history" size={20} className="text-belo-violet-text" /> Bitácora de operaciones
                  </h2>
                  <span className="belo-chip belo-chip-mint">
                    <span className="size-1.5 rounded-full bg-belo-mint-ink" /> Auditoría en vivo
                  </span>
                </div>
                <Link href="/historial" className="mt-3 inline-block text-sm font-semibold text-belo-violet-text">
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
                  <Icon name="bell" size={20} className="text-belo-violet-text" /> Lo que detectó el vigía
                </h2>
                {snap.events.length === 0 ? (
                  <p className="mt-3 text-sm text-belo-muted">Nada todavía. Simula un movimiento o adelanta el reloj.</p>
                ) : (
                  <ul className="mt-3 divide-y text-sm" data-testid="events">
                    {snap.events.map((e, i) => (
                      <li key={i} className="py-2.5">
                        {describeEvent(e, (iso) => hora.format(new Date(iso)))}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Movimientos */}
              <section className="belo-card p-6">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                  <Icon name="receipt" size={20} className="text-belo-violet-text" /> Movimientos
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
