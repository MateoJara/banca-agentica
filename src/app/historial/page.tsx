// Historial (Mockups estilo: "Historial"): la bitácora completa de operaciones, con filtros y exportar a CSV.
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { countPending, getBitacora, PENDING_STATUSES } from '@/app/panel/bitacora';
import { LogRow } from '@/app/panel/LogRow';
import { formatMoney } from '@/lib/format';
import { getPaymentHistory, MOVEMENT_STATUS, ORIGIN_LABEL, PAYMENT_KINDS, type PaymentRow } from '@/lib/dashboard/payments';
import { pesos } from '@/lib/dashboard/format';

export const dynamic = 'force-dynamic';

const FILTERS = [
  { key: 'todas', label: 'Todas', match: () => true },
  { key: 'pendientes', label: 'Pendientes', match: (s: string) => (PENDING_STATUSES as readonly string[]).includes(s) },
  { key: 'aprobadas', label: 'Aprobadas', match: (s: string) => s === 'success' },
  { key: 'otras', label: 'Rechazadas y vencidas', match: (s: string) => ['rejected', 'expired', 'failed', 'blocked'].includes(s) },
] as const;

// "lun 3 nov, 6:00 p. m." en hora de Colombia
const when = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Monto de un movimiento en su moneda; si es en dólares, también en pesos. Los cambios muestran las dos puntas.
function Amount({ m }: { m: PaymentRow }) {
  const own = formatMoney({ amount: m.monto, currency: m.moneda });
  if (m.group === 'cambio') {
    // De dólares a pesos se sabe cuántos pesos llegaron; de pesos a dólares la fila solo guarda los pesos que salieron
    return (
      <span className="shrink-0 text-right text-sm font-semibold text-belo-ink">
        {own} <span aria-hidden="true">→</span>
        <span className="sr-only">a</span>{' '}
        <span className="block text-xs font-medium text-belo-mint-ink">
          {m.moneda === 'USDT' ? `+${pesos(m.monto_cop)}` : 'dólares (USDT)'}
        </span>
      </span>
    );
  }
  const sign = m.tipo === 'ingreso' ? '+' : '−';
  return (
    <span className={`shrink-0 text-right text-sm font-semibold ${m.tipo === 'ingreso' ? 'text-belo-mint-ink' : 'text-belo-ink'}`}>
      {sign}
      {own}
      {m.moneda === 'USDT' && <span className="block text-xs font-normal text-belo-faint">{pesos(m.monto_cop)}</span>}
    </span>
  );
}

export default async function HistorialPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string; error?: string; mes?: string; tipo?: string }>;
}) {
  const { f, error, mes, tipo } = await searchParams;
  const filter = FILTERS.find((x) => x.key === f) ?? FILTERS[0];
  const { log, payments } = await withDemoState(async () => {
    getOrchestrator(); // registra el estado del orquestador antes de leer
    return { log: getBitacora(), payments: await getPaymentHistory({ month: mes, kind: tipo }) };
  });
  // Los filtros de las dos secciones viajan juntos en la URL
  const href = (p: { f?: string; mes?: string; tipo?: string }, anchor = '') => {
    const q = new URLSearchParams();
    const next = { f: filter.key, mes: payments.month, tipo: payments.kind, ...p };
    if (next.f !== 'todas') q.set('f', next.f);
    if (next.mes) q.set('mes', next.mes);
    if (next.tipo !== 'todo') q.set('tipo', next.tipo);
    const qs = q.toString();
    return `/historial${qs ? `?${qs}` : ''}${anchor}`;
  };
  const monthName = payments.months.find((m) => m.key === payments.month)?.label ?? '';
  const shown = log.filter(({ proposal: p, operation: op }) => filter.match(op?.status ?? p.status));

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="historial" pending={countPending(log)} />
        <div className="mx-auto mt-8 flex max-w-[1280px] flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="belo-display text-5xl text-white sm:text-6xl">
              Lo que hizo <span className="text-belo-violet-text">tu agente</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-white/70">
              Cada propuesta, por qué la hizo y cómo terminó.
            </p>
          </div>
          <a href="/api/historial" download className="belo-btn belo-btn-white">
            <Icon name="receipt" size={16} /> Exportar CSV
          </a>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
        <div className="mx-auto max-w-3xl">
          {error && (
            <p role="alert" className="mb-4 rounded-2xl border border-belo-error/40 bg-belo-error/10 p-4 text-sm text-belo-error">
              {error}
            </p>
          )}
          <section className="belo-card p-6" aria-label="Operaciones">
            <div className="grid grid-cols-2 gap-1 rounded-3xl bg-belo-canvas p-1 text-center text-sm font-semibold sm:grid-cols-4 sm:rounded-full">
              {FILTERS.map((x) => (
                <Link
                  key={x.key}
                  href={href({ f: x.key })}
                  className={`rounded-full px-2 py-1.5 ${x.key === filter.key ? 'bg-belo-violet text-white' : 'text-belo-muted hover:text-belo-ink'}`}
                >
                  {x.label}
                </Link>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="mt-4 text-sm text-belo-muted">
                {log.length === 0
                  ? 'Todavía no hay propuestas ni operaciones. Ve al panel, pulsa +4 h reloj y vuelve.'
                  : 'No hay operaciones en este filtro.'}
              </p>
            ) : (
              <ul className="mt-4 space-y-3" data-testid="historial">
                {shown.map((entry) => (
                  <LogRow key={entry.proposal.id} entry={entry} returnTo="/historial" />
                ))}
              </ul>
            )}
          </section>

          {/* D26 y D28: el historial de pagos sale de sus tablas en Supabase (o de la memoria sin llaves): el
              ejemplo del año y lo de Belo, con la misma categoría que el resumen */}
          <section className="belo-card mt-6 scroll-mt-6 p-6" aria-labelledby="pagos-titulo" id="pagos">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="pagos-titulo" className="text-lg font-bold text-belo-ink">
                  Historial de pagos
                </h2>
                <p className="mt-1 text-sm">
                  Todo lo que entró y salió de tu Belo, mes a mes. Son los mismos movimientos de tu{' '}
                  <Link href="/resumen" className="font-semibold text-belo-violet-text hover:underline">
                    Resumen
                  </Link>
                  , con la misma categoría.
                </p>
              </div>
              <a href="/api/historial/pagos" download className="belo-btn belo-btn-ghost !py-1.5 text-sm">
                <Icon name="receipt" size={15} /> Pagos en CSV
              </a>
            </div>

            <nav aria-label="Mes" className="-mx-1 mt-4 flex gap-1 overflow-x-auto px-1 pb-1">
              {payments.months.map((m) => (
                <Link
                  key={m.key}
                  href={href({ mes: m.key }, '#pagos')}
                  aria-current={m.key === payments.month ? 'page' : undefined}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${m.key === payments.month ? 'bg-belo-violet text-white' : 'bg-belo-canvas text-belo-muted hover:text-belo-ink'}`}
                >
                  {m.short}
                </Link>
              ))}
            </nav>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-2xl bg-belo-canvas p-3">
                <dt className="text-xs text-belo-faint">Te entró</dt>
                <dd className="font-semibold text-belo-mint-ink">{pesos(payments.totals.income)}</dd>
              </div>
              <div className="rounded-2xl bg-belo-canvas p-3">
                <dt className="text-xs text-belo-faint">Gastaste</dt>
                <dd className="font-semibold text-belo-ink">{pesos(payments.totals.spent)}</dd>
              </div>
              <div className="rounded-2xl bg-belo-canvas p-3">
                <dt className="text-xs text-belo-faint">Cambiaste a pesos</dt>
                <dd className="font-semibold text-belo-ink">{pesos(payments.totals.changed)}</dd>
              </div>
              <div className="rounded-2xl bg-belo-canvas p-3">
                <dt className="text-xs text-belo-faint">A tu otra cuenta</dt>
                <dd className="font-semibold text-belo-ink">{pesos(payments.totals.sent)}</dd>
              </div>
            </dl>

            <div className="mt-4 grid grid-cols-2 gap-1 rounded-3xl bg-belo-canvas p-1 text-center text-sm font-semibold sm:grid-cols-4 sm:rounded-full">
              {PAYMENT_KINDS.map((k) => (
                <Link
                  key={k.key}
                  href={href({ tipo: k.key }, '#pagos')}
                  className={`rounded-full px-2 py-1.5 ${k.key === payments.kind ? 'bg-belo-violet text-white' : 'text-belo-muted hover:text-belo-ink'}`}
                >
                  {k.label}
                </Link>
              ))}
            </div>

            {payments.shown.length === 0 ? (
              <p className="mt-4 text-sm text-belo-muted">No hay movimientos de este tipo en {monthName}.</p>
            ) : (
              <ul className="mt-4 divide-y divide-white/[0.06]" data-testid="pagos" aria-label={`Movimientos de ${monthName}`}>
                {payments.shown.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-3">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: m.color }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-belo-ink">{m.descripcion}</span>
                      <span className="block text-xs text-belo-faint">
                        {when.format(new Date(m.fecha))} · {m.label}
                        {m.contraparte?.startsWith('@') ? ` · ${m.contraparte}` : ''}
                        {m.origen !== 'ejemplo' ? ` · ${ORIGIN_LABEL[m.origen]}` : ''}
                        {m.estado !== 'success' ? ` · ${MOVEMENT_STATUS[m.estado] ?? m.estado}` : ''}
                      </span>
                    </span>
                    <Amount m={m} />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-belo-faint">
              Hasta el 27 nov es un historial de ejemplo de Francisco ({payments.exampleCount} movimientos); lo de la demo
              ({payments.liveCount}) se suma al momento. Guardado en {payments.storage === 'supabase' ? 'Supabase' : 'la memoria de este servidor'}.
            </p>
          </section>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
