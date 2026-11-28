// H-20 Pantalla que imita la aprobación de Belo (link + código por correo) para el mock.
// En Belo real esta pantalla es de Belo; aquí solo existe para la demo.
import Link from 'next/link';
import { formatMoney } from '@/lib/agent';
import { getBeloMock } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { nowIso } from '@/lib/watcher/clock';
import { approveAction } from './actions';
import { Countdown } from './countdown';

export const dynamic = 'force-dynamic';

const STATUS_TEXT: Record<string, string> = {
  awaiting_approval: 'Esperando tu aprobación',
  pending: 'Procesando',
  success: 'Aprobada y completada',
  failed: 'No se pudo completar',
  expired: 'Vencida',
};

const btn = 'w-full rounded bg-black px-4 py-3 text-sm font-semibold text-white hover:opacity-90 dark:bg-white dark:text-black';

export default async function AprobarPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const { ref } = await params;
  const { error } = await searchParams;

  const view = await withDemoState(async () => {
    const found = getOrchestrator().findByRef(ref);
    if (!found) return null;
    return {
      ...found,
      code: found.operation.status === 'awaiting_approval' ? getBeloMock().getApprovalCode(ref) : undefined,
      secondsLeft: Math.max(0, Math.floor((Date.parse(found.proposal.expiresAt) - Date.parse(nowIso())) / 1000)),
    };
  });

  if (!view) {
    return (
      <main className="mx-auto max-w-md space-y-4 p-6 font-sans">
        <h1 className="text-xl font-semibold">Aprobación no encontrada</h1>
        <p className="text-sm opacity-80">El link no existe o ya se reinició la demo. No se movió nada.</p>
        <Link href="/chat" className="text-sm underline">
          Volver al chat
        </Link>
      </main>
    );
  }

  const { operation, proposal, code, secondsLeft } = view;
  const waiting = operation.status === 'awaiting_approval' && secondsLeft > 0;
  const destino =
    proposal.action === 'transfer_belotag'
      ? `a ${proposal.to?.belotag ?? 'otro belotag'}`
      : `a ${proposal.to?.currency === 'USDT' ? 'dólares digitales (USDT)' : 'pesos digitales (COLt)'}`;

  return (
    <main className="mx-auto max-w-md space-y-5 p-6 font-sans">
      <header>
        <p className="text-xs uppercase tracking-wide opacity-60">Belo · simulado para la demo</p>
        <h1 className="text-2xl font-semibold">Aprobar operación</h1>
      </header>

      <section className="space-y-2 rounded border p-4" aria-label="Detalle de la operación">
        <p className="text-3xl font-semibold">{formatMoney(proposal.amount)}</p>
        <p className="text-sm">Pasar {destino}</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <dt className="opacity-60">Te quedarían</dt>
          <dd>{formatMoney(proposal.balanceAfter)} en pesos</dd>
          <dt className="opacity-60">Cuenta</dt>
          <dd className="break-words">{proposal.calculation}</dd>
          <dt className="opacity-60">Estado</dt>
          <dd data-testid="status">{STATUS_TEXT[operation.status] ?? operation.status}</dd>
          <dt className="opacity-60">Referencia</dt>
          <dd className="font-mono">{operation.beloRef}</dd>
        </dl>
      </section>

      {error && (
        <p role="alert" className="rounded border border-red-500 bg-red-500/10 p-3 text-sm">
          {error}
        </p>
      )}

      {operation.status === 'success' && (
        <p role="status" className="rounded border border-green-600 bg-green-600/10 p-3 text-sm">
          Listo. La operación se completó y te avisamos en el chat con tu saldo final.
        </p>
      )}

      {waiting && (
        <>
          <form action={approveAction.bind(null, operation.beloRef)} className="space-y-3">
            <label htmlFor="code" className="block text-sm font-medium">
              Código de 6 dígitos que te llegó al correo
            </label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              className="w-full rounded border bg-transparent px-3 py-3 font-mono text-lg tracking-widest"
            />
            <button type="submit" className={btn}>
              Aprobar
            </button>
            <p className="text-xs opacity-70">
              Vence en <Countdown secondsLeft={secondsLeft} />. Escribe el código solo aquí, nunca en el chat.
            </p>
          </form>

          {code && (
            <aside className="rounded border border-dashed p-3 text-sm" aria-label="Correo simulado">
              <p className="text-xs uppercase tracking-wide opacity-60">Correo de Belo (simulado)</p>
              <p>
                Tu código de aprobación es <span className="font-mono font-semibold">{code}</span>
              </p>
            </aside>
          )}
        </>
      )}

      {!waiting && operation.status === 'awaiting_approval' && (
        <p className="text-sm">Esta aprobación venció. No se movió nada.</p>
      )}

      <Link href="/chat" className="block text-center text-sm underline">
        Volver al chat
      </Link>
    </main>
  );
}
