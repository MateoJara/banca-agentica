// Una fila de la bitácora, igual en el panel y en /historial. Solo lectura, salvo los botones de
// una propuesta que espera: Rechazar (ahí mismo) y Aprobar, que lleva a /aprobar (el código lo escribe Francisco).
import Link from 'next/link';
import type { OpStatus } from '@/contratos';
import { formatMoney } from '@/lib/agent/router';
import { rejectProposalAction } from './actions';
import { RULE_LABEL, statusLabel, type LogEntry } from './bitacora';

export const STATUS_CHIP: Record<OpStatus, string> = {
  proposed: 'belo-chip',
  awaiting_approval: 'belo-chip belo-chip-warn',
  pending: 'belo-chip belo-chip-warn',
  success: 'belo-chip belo-chip-mint',
  failed: 'belo-chip belo-chip-error',
  expired: 'belo-chip belo-chip-error',
  rejected: 'belo-chip belo-chip-error',
  blocked: 'belo-chip belo-chip-error',
};

export const hora = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function LogRow({
  entry: { proposal: p, operation: op },
  returnTo = '/panel',
}: {
  entry: LogEntry;
  returnTo?: '/panel' | '/historial';
}) {
  const status = op?.status ?? p.status;
  const waiting = status === 'awaiting_approval' || status === 'proposed';
  return (
    <li className={`rounded-2xl border p-4 ${waiting ? 'border-belo-violet/40 bg-belo-violet-soft' : 'bg-belo-canvas'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className={STATUS_CHIP[status]}>{statusLabel(status, Boolean(op))}</span>
          <p className="mt-1.5 font-bold">
            {RULE_LABEL[p.ruleType]}
            {p.to?.currency && p.to.currency !== p.amount.currency && ` → ${p.to.currency}`}
            {p.to?.belotag && ` → ${p.to.belotag}`}
          </p>
        </div>
        <p className="shrink-0 text-lg font-extrabold">{formatMoney(p.amount)}</p>
      </div>
      <p className="mt-1 font-mono text-xs text-belo-muted">{p.calculation}</p>
      <p className="mt-1 text-xs text-belo-muted">
        Queda {formatMoney(p.balanceAfter)} · {waiting ? 'vence' : 'registrada'} {hora.format(new Date(waiting ? p.expiresAt : (op?.updatedAt ?? p.expiresAt)))}
        {op && !op.beloRef.startsWith('sobre-') && ` · Belo ${op.beloRef}`}
      </p>
      {status === 'awaiting_approval' && op && (
        <div className="mt-3 flex justify-end">
          <Link href={`/aprobar/${op.beloRef}`} className="belo-btn belo-btn-primary !py-1.5">
            Aprobar en Belo →
          </Link>
        </div>
      )}
      {status === 'proposed' && (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <form action={rejectProposalAction}>
            <input type="hidden" name="proposalId" value={p.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button type="submit" className="belo-btn belo-btn-ghost !py-1.5">
              Rechazar
            </button>
          </form>
          <Link href="/chat" className="belo-btn belo-btn-primary !py-1.5">
            Responder en el chat →
          </Link>
        </div>
      )}
    </li>
  );
}
