// H-24 Bitácora del panel: cada propuesta del orquestador con su operación en Belo.
// Usa Orchestrator.listLog cuando exista (pedido a P2 en el issue #13). Mientras tanto muestra solo
// la última propuesta, que es lo único que el orquestador expone hoy. Es solo lectura.
import type { Operation, OpStatus, Proposal, RuleType } from '@/contratos';
import { LAURA_ID } from '@/lib/belo';
import { getOrchestrator } from '@/lib/orchestrator';

export type LogEntry = { proposal: Proposal; operation?: Operation };

type WithListLog = { listLog?: (userId: string) => LogEntry[] };

export function getBitacora(userId: string = LAURA_ID): LogEntry[] {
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
  manual_transfer: 'Pedido de Laura', // H-36, contrato #14 (P1)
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
