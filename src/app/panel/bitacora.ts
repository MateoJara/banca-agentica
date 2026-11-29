// H-24 Bitácora del panel: cada propuesta del orquestador con su operación en Belo.
// Usa Orchestrator.listLog cuando exista (pedido a P2 en el issue #13). Mientras tanto muestra solo
// la última propuesta, que es lo único que el orquestador expone hoy. Es solo lectura.
import type { Operation, OpStatus, Proposal, RuleType } from '@/contratos';
import { FRANCISCO_ID } from '@/lib/belo';
import { getOrchestrator } from '@/lib/orchestrator';

export type LogEntry = { proposal: Proposal; operation?: Operation };

type WithListLog = { listLog?: (userId: string) => LogEntry[] };

export function getBitacora(userId: string = FRANCISCO_ID): LogEntry[] {
  const orchestrator = getOrchestrator();
  const listLog = (orchestrator as unknown as WithListLog).listLog;
  if (typeof listLog === 'function') return listLog.call(orchestrator, userId);
  const latest = orchestrator.latestProposal(userId);
  return latest ? [{ proposal: latest }] : [];
}

export const RULE_LABEL: Record<RuleType, string> = {
  idle_balance: 'Saldo ocioso',
  round_up: 'Redondeo',
  payday: 'Quincena',
  income_split: 'Reparto del pago',
  fx_alert: 'Alerta de tasa',
  bill_reminder: 'Recordatorio de pago',
  daily_cap: 'Tope diario',
  monthly_cap: 'Tope mensual',
  manual_transfer: 'Pedido de Francisco', // H-36, contrato #14 (P1)
};

export const STATUS_LABEL: Record<OpStatus, string> = {
  proposed: 'Propuesta',
  awaiting_approval: 'Esperando aprobación',
  pending: 'En proceso',
  success: 'Hecha',
  failed: 'Falló',
  expired: 'Vencida',
  rejected: 'Rechazada',
  blocked: 'Bloqueada por tope',
};

// Exportar a CSV (/historial). Una fila por propuesta. Las celdas que empiezan con = + - @ se
// prefijan con comilla para que Excel no las lea como fórmulas.
const csvCell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(log: readonly LogEntry[]): string {
  const rows = [['fecha', 'regla', 'monto', 'moneda', 'estado', 'destino', 'referencia_belo', 'calculo']];
  for (const { proposal: p, operation: op } of log) {
    const status = op?.status ?? p.status;
    rows.push([
      op?.updatedAt ?? p.expiresAt,
      RULE_LABEL[p.ruleType],
      p.amount.amount,
      p.amount.currency,
      status === 'rejected' && op ? 'Cancelada' : STATUS_LABEL[status],
      p.to?.belotag ?? p.to?.currency ?? (p.to?.envelopeId ? 'sobre' : ''),
      op?.beloRef ?? '',
      p.calculation,
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Etiqueta de estado: una propuesta rechazada que ya tenía operación en Belo fue cancelada por Francisco. */
export function statusLabel(status: OpStatus, hasOperation: boolean): string {
  return status === 'rejected' && hasOperation ? 'Cancelada' : STATUS_LABEL[status];
}

/** Estados que esperan a Francisco o a Belo: lo que cuenta la campana y el filtro "Pendientes". */
export const PENDING_STATUSES: readonly OpStatus[] = ['proposed', 'awaiting_approval', 'pending'];

export function countPending(log: readonly LogEntry[]): number {
  return log.filter(({ proposal: p, operation: op }) => PENDING_STATUSES.includes(op?.status ?? p.status)).length;
}
