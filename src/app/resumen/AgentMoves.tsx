// D32: "Lo que movió el agente este mes" en /resumen. Sale del historial de pagos (tabla `movimientos`), igual que
// la respuesta del chat a "¿qué pagos hiciste?" (lib/agent/history-chat). Solo lectura.
import Decimal from 'decimal.js';
import Link from 'next/link';
import type { AgentMonth } from '@/lib/agent/history-chat';
import { formatMoney } from '@/lib/format';

const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });

const ESTADO: Record<string, { text: string; cls: string }> = {
  success: { text: 'Hecho', cls: 'belo-chip-mint' },
  pending: { text: 'Procesando', cls: '' },
  awaiting_approval: { text: 'Espera tu aprobación', cls: '' },
  failed: { text: 'No se hizo', cls: '' },
};

export function AgentMoves({ a }: { a: AgentMonth }) {
  const totals = [
    { label: 'Pagado o enviado', value: formatMoney({ amount: a.paidCop, currency: 'COLt' }), show: new Decimal(a.paidCop).gt(0) },
    { label: 'Dólares cambiados a pesos', value: formatMoney({ amount: a.changedUsdt, currency: 'USDT' }), show: new Decimal(a.changedUsdt).gt(0) },
    { label: 'Pesos pasados a dólares', value: formatMoney({ amount: a.changedCop, currency: 'COLt' }), show: new Decimal(a.changedCop).gt(0) },
  ].filter((t) => t.show);

  return (
    <section id="agente" className="belo-card scroll-mt-24 p-6" aria-labelledby="agente-titulo">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="agente-titulo" className="text-lg font-bold text-belo-ink">
          Lo que movió el agente este mes
        </h2>
        <Link href="/historial" className="text-sm font-semibold text-belo-violet-text hover:underline">
          Ver el historial completo →
        </Link>
      </div>
      <p className="mt-1 text-sm text-belo-muted">
        Cada pago, envío o cambio que aprobaste en Belo. Los pagos y envíos cuentan como gasto en este resumen; los cambios de
        moneda no. También se lo puedes preguntar al agente: <em>¿qué pagos hiciste?</em>
      </p>
      {a.moves.length === 0 ? (
        <p className="mt-4 text-sm text-belo-muted">Este mes el agente todavía no ha movido nada.</p>
      ) : (
        <>
          {totals.length > 0 && (
            <dl className="mt-4 grid gap-3 sm:grid-cols-3">
              {totals.map((t) => (
                <div key={t.label} className="rounded-2xl border bg-belo-canvas p-3">
                  <dt className="text-xs text-belo-muted">{t.label}</dt>
                  <dd className="text-xl font-bold tabular-nums">{t.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <ul className="mt-4 divide-y divide-white/5">
            {a.moves.slice(0, 8).map((m) => {
              const st = ESTADO[m.status] ?? { text: m.status, cls: '' };
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="font-semibold">{m.description}</span>
                    <span className="text-belo-muted"> · {fecha.format(new Date(m.at))} · {m.kind === 'cambio' ? 'cambio de moneda' : 'pago'}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={`belo-chip ${st.cls}`}>{st.text}</span>
                    <strong className="tabular-nums">{formatMoney({ amount: m.amount, currency: m.currency })}</strong>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
