// Historial (Mockups estilo: "Historial"): la bitácora completa de operaciones, con filtros y exportar a CSV.
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { countPending, getBitacora, PENDING_STATUSES } from '@/app/panel/bitacora';
import { LogRow } from '@/app/panel/LogRow';
import { formatMoney } from '@/lib/format';
import { getPaymentHistory, MOVEMENT_STATUS, ORIGIN_LABEL } from '@/lib/dashboard/payments';

export const dynamic = 'force-dynamic';

const FILTERS = [
  { key: 'todas', label: 'Todas', match: () => true },
  { key: 'pendientes', label: 'Pendientes', match: (s: string) => (PENDING_STATUSES as readonly string[]).includes(s) },
  { key: 'aprobadas', label: 'Aprobadas', match: (s: string) => s === 'success' },
  { key: 'otras', label: 'Rechazadas y vencidas', match: (s: string) => ['rejected', 'expired', 'failed', 'blocked'].includes(s) },
] as const;

export default async function HistorialPage({ searchParams }: { searchParams: Promise<{ f?: string; error?: string }> }) {
  const { f, error } = await searchParams;
  const filter = FILTERS.find((x) => x.key === f) ?? FILTERS[0];
  const { log, payments } = await withDemoState(async () => {
    getOrchestrator(); // registra el estado del orquestador antes de leer
    return { log: getBitacora(), payments: await getPaymentHistory() };
  });
  const shown = log.filter(({ proposal: p, operation: op }) => filter.match(op?.status ?? p.status));

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="historial" pending={countPending(log)} />
        <div className="mx-auto mt-8 flex max-w-[1280px] flex-wrap items-end justify-between gap-4">
          <div>
            <p className="belo-eyebrow">Auditoría del agente</p>
            <h1 className="belo-display mt-2 text-5xl text-white sm:text-6xl">
              Historial de <span className="text-belo-violet-text">operaciones</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-white/70">
              Cada propuesta con su regla, la cuenta que se hizo y cómo terminó. Nada se mueve sin tu aprobación.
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
                  href={`/historial?f=${x.key}`}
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

          {/* D26: el historial de pagos sale de sus tablas en Supabase (o de la memoria sin llaves) */}
          <section className="belo-card mt-6 p-6" aria-label="Historial de pagos" id="pagos">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-belo-ink">Historial de pagos</h2>
                <p className="mt-1 text-sm">
                  Lo que entró y salió de tu cuenta en Belo, con las operaciones que aprobaste. También alimenta el{' '}
                  <Link href="/resumen" className="font-semibold text-belo-violet-text hover:underline">
                    Resumen
                  </Link>
                  .
                </p>
              </div>
              <a href="/api/historial/pagos" download className="belo-btn belo-btn-ghost !py-1.5 text-sm">
                <Icon name="receipt" size={15} /> Pagos en CSV
              </a>
            </div>
            {payments.live.length === 0 ? (
              <p className="mt-4 text-sm text-belo-muted">Todavía no hay pagos en esta demo.</p>
            ) : (
              <ul className="mt-4 divide-y divide-white/[0.06]" data-testid="pagos">
                {payments.live.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-belo-ink">{m.descripcion}</span>
                      <span className="text-xs text-belo-faint">
                        {new Date(m.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                        {' · '}
                        {ORIGIN_LABEL[m.origen]}
                        {m.estado !== 'success' ? ` · ${MOVEMENT_STATUS[m.estado] ?? m.estado}` : ''}
                      </span>
                    </span>
                    <span className={`text-sm font-semibold ${m.tipo === 'ingreso' ? 'text-belo-mint-ink' : 'text-belo-ink'}`}>
                      {m.tipo === 'ingreso' ? '+' : '−'}
                      {formatMoney({ amount: m.monto, currency: m.moneda })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-belo-faint">
              Además, {payments.exampleCount} movimientos de ejemplo de 2026 (para el resumen del año) · guardado en{' '}
              {payments.storage === 'supabase' ? 'Supabase' : 'la memoria de este servidor'}.
            </p>
          </section>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
