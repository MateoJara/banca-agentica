// Panel de demo (H-50): simular gasto o ingreso, adelantar el reloj y reiniciar. Más abajo, la
// bitácora (H-24) y la prueba de facturas (H-40, H-41).
import type { WatchEvent } from '@/contratos';
import { formatMoney } from '@/lib/agent/router';
import { withDemoState } from '@/lib/db/demo-state';
import { advanceAction, dollarRateAction, resetAction, simulateAction } from './actions';
import { getBitacora, RULE_LABEL, STATUS_LABEL } from './bitacora';
import { getDemoSnapshot } from './demo';
import { InvoiceForm } from './InvoiceForm';
import { SAMPLE_INVOICES } from '@/lib/invoices/history';

// El estado cambia con cada botón
export const dynamic = 'force-dynamic';

const hora = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function describeEvent(e: WatchEvent): string {
  switch (e.kind) {
    case 'expense_detected':
      return `Gasto de ${formatMoney(e.amount)} · ${hora.format(new Date(e.at))}`;
    case 'income_detected':
      return `Ingreso de ${formatMoney(e.amount)} · ${hora.format(new Date(e.at))}`;
    case 'idle_balance':
      return `Saldo quieto: ${formatMoney(e.available)} sin movimiento desde ${hora.format(new Date(e.idleSince))}`;
    case 'round_up_batch':
      return `Lote de redondeo del día · ${hora.format(new Date(e.at))}`;
    case 'fx_rate':
      return `Dólar a ${formatMoney({ amount: e.copPerUsdt, currency: 'COLt' })} (promedio ${formatMoney({ amount: e.avg30d, currency: 'COLt' })}) · ${hora.format(new Date(e.at))}`;
  }
}

const btn ='rounded border px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10';
const input = 'rounded border bg-transparent px-2 py-2 text-sm';

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  // Lee el estado compartido (D11): lo mismo que ven el chat, WhatsApp y /aprobar
  const { snap, log } = await withDemoState(async () => ({
    snap: await getDemoSnapshot(),
    log: getBitacora(),
  }));

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6 font-sans">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Panel de demo</h1>
          <p className="text-sm opacity-70">Laura · Belo simulado</p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wide opacity-60">Hora de la demo</p>
          <p className="font-mono text-lg" data-testid="clock">
            {hora.format(new Date(snap.clock))}
          </p>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded border border-red-500 bg-red-500/10 p-3 text-sm">
          {error}
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded border p-4">
          <h2 className="font-semibold">Simular movimiento</h2>
          <form action={simulateAction} className="space-y-2">
            <div className="flex gap-2">
              <select name="kind" className={input} aria-label="Tipo">
                <option value="expense">Gasto</option>
                <option value="income">Ingreso</option>
              </select>
              <select name="currency" className={input} aria-label="Moneda">
                <option value="COLt">Pesos</option>
                <option value="USDT">Dólares (USDT)</option>
              </select>
              <input
                name="amount"
                inputMode="decimal"
                required
                placeholder="45000"
                aria-label="Monto en pesos"
                className={`${input} w-full font-mono`}
              />
            </div>
            <input
              name="description"
              maxLength={60}
              placeholder="Descripción (opcional)"
              aria-label="Descripción"
              className={`${input} w-full`}
            />
            <button type="submit" className={btn}>
              Simular
            </button>
          </form>
        </div>

        <div className="space-y-3 rounded border p-4">
          <h2 className="font-semibold">Reloj y reinicio</h2>
          <div className="flex flex-wrap gap-2">
            {[1, 4, 24].map((h) => (
              <form key={h} action={advanceAction}>
                <input type="hidden" name="hours" value={h} />
                <button type="submit" className={btn}>
                  Adelantar {h} h
                </button>
              </form>
            ))}
          </div>
          <form action={resetAction}>
            <button type="submit" className={`${btn} border-red-500 text-red-600`}>
              Reiniciar demo
            </button>
          </form>
          <p className="text-xs opacity-60">
            Reiniciar vuelve saldos, movimientos, propuestas y reloj a los datos de Laura.
          </p>
        </div>

        <div className="space-y-3 rounded border p-4 sm:col-span-2">
          <h2 className="font-semibold">Dólar</h2>
          <p className="text-sm" data-testid="fx">
            1 USDT = <span className="font-mono">{formatMoney({ amount: snap.fx.copPerUsdt, currency: 'COLt' })}</span>
            <span className="opacity-60">
              {' '}
              · promedio del mes {formatMoney({ amount: snap.fx.avg30d, currency: 'COLt' })}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            {['3900', '4000', '4100', '4200'].map((r) => (
              <form key={r} action={dollarRateAction}>
                <input type="hidden" name="rate" value={r} />
                <button type="submit" className={btn}>
                  {formatMoney({ amount: r, currency: 'COLt' })}
                </button>
              </form>
            ))}
            <form action={dollarRateAction} className="flex gap-2">
              <input
                name="rate"
                inputMode="decimal"
                required
                placeholder="4150"
                aria-label="Pesos por dólar"
                className={`${input} w-24 font-mono`}
              />
              <button type="submit" className={btn}>
                Mover el dólar
              </button>
            </form>
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Saldos</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {snap.balances.map((b) => (
            <li key={b.currency} className="flex justify-between rounded border p-3">
              <span>{b.currency}</span>
              <span className="font-mono">{formatMoney({ amount: b.available, currency: b.currency })}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Lo que detectó el vigía</h2>
        {snap.events.length === 0 ? (
          <p className="text-sm opacity-60">Nada todavía. Simula un movimiento o adelanta el reloj.</p>
        ) : (
          <ul className="divide-y rounded border" data-testid="events">
            {snap.events.map((e, i) => (
              <li key={i} className="p-3 text-sm">
                {describeEvent(e)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Bitácora</h2>
        {log.length === 0 ? (
          <p className="text-sm opacity-60">Todavía no hay propuestas ni operaciones.</p>
        ) : (
          <ul className="divide-y rounded border" data-testid="bitacora">
            {log.map(({ proposal: p, operation: op }) => (
              <li key={p.id} className="space-y-1 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {RULE_LABEL[p.ruleType]} · {formatMoney(p.amount)}
                    {p.to?.currency && p.to.currency !== p.amount.currency && ` → ${p.to.currency}`}
                    {p.to?.belotag && ` → ${p.to.belotag}`}
                  </span>
                  <span className="rounded-full border px-2 py-0.5 text-xs">
                    {STATUS_LABEL[op?.status ?? p.status]}
                  </span>
                </div>
                <p className="font-mono text-xs opacity-70">{p.calculation}</p>
                <p className="text-xs opacity-60">
                  Queda {formatMoney(p.balanceAfter)} · vence {hora.format(new Date(p.expiresAt))}
                  {op && ` · Belo ${op.beloRef}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Movimientos</h2>
        <ul className="divide-y rounded border">
          {snap.transactions.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-4 p-3 text-sm">
              <div>
                <p>{t.description ?? t.counterparty ?? t.type}</p>
                <p className="text-xs opacity-60">
                  {hora.format(new Date(t.at))}
                  {t.id.startsWith('sim-') && ' · simulado'}
                </p>
              </div>
              <span className={`font-mono ${t.direction === 'in' ? 'text-green-600' : ''}`}>
                {t.direction === 'in' ? '+' : '−'}
                {formatMoney(t.amount)}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <InvoiceForm samples={SAMPLE_INVOICES} />
    </main>
  );
}
