// Lleva el historial de pagos, la bitácora del agente y las metas de la demo a sus tablas (D26). Corre después
// de guardar el estado en Supabase (registerAfterSave) y antes de leer /resumen y /historial. Debe correr
// dentro de withDemoState: lee el Belo simulado y el orquestador de la demo que está cargada.
import Decimal from 'decimal.js';
import type { Proposal } from '@/contratos';
import { getBelo, FRANCISCO_ID, type Tx } from '@/lib/belo';
import { AGENT_OP_PREFIX } from '@/lib/belo/mock';
import { registerAfterSave } from '@/lib/db/demo-state';
import { historyStore, type GoalRow, type HistoryStore, type MovementRow, type OperationRow } from '@/lib/db/history-store';
import { getOrchestrator } from '@/lib/orchestrator';
import { DEMO_START } from '@/lib/watcher/clock';
import { categorize, incomeSource } from './categories';
import { franciscoHistory2026 } from './history';

// El historial de ejemplo llega hasta el día antes de que empiece la demo
export const EXAMPLE_UNTIL = `${DEMO_START.slice(0, 10)}T00:00:00-05:00`;
// Tasa con la que se pasan a pesos los movimientos en dólares si Belo no responde la suya
const FALLBACK_RATE = '4000';

/** Movimiento del Belo simulado → fila del historial de pagos (en su moneda y en pesos). */
export function movementFromTx(key: string, t: Tx, copPerUsdt: string): MovementRow {
  const kind = t.direction === 'in' ? 'ingreso' : 'gasto';
  const description = t.description ?? t.counterparty ?? 'Movimiento';
  const cop = t.amount.currency === 'USDT' ? new Decimal(t.amount.amount).times(copPerUsdt) : new Decimal(t.amount.amount);
  return {
    demo_key: key,
    id: t.id,
    fecha: t.at,
    descripcion: description,
    tipo: kind,
    monto: new Decimal(t.amount.amount).toFixed(2),
    moneda: t.amount.currency,
    monto_cop: cop.toFixed(2),
    categoria: kind === 'gasto' ? categorize(description) : null,
    fuente: kind === 'ingreso' ? incomeSource(description) : null,
    contraparte: t.counterparty ?? null,
    operacion: t.type,
    estado: t.status,
    origen: t.id.startsWith(AGENT_OP_PREFIX) ? 'agente' : 'belo',
  };
}

/** El historial de ejemplo de 2026 como filas (siempre las mismas: el generador tiene semilla). */
export function exampleMovements(key: string): MovementRow[] {
  return franciscoHistory2026(EXAMPLE_UNTIL).map((t) => ({
    demo_key: key,
    id: t.id,
    fecha: t.date,
    descripcion: t.description,
    tipo: t.kind,
    monto: t.amount,
    moneda: 'COLt',
    monto_cop: t.amount,
    categoria: t.kind === 'gasto' ? categorize(t.description) : null,
    fuente: t.kind === 'ingreso' ? incomeSource(t.description) : null,
    contraparte: null,
    operacion: 'transfer',
    estado: 'success',
    origen: 'ejemplo',
  }));
}

function destination(p: Proposal): string | null {
  return p.to?.belotag ?? p.to?.envelopeId ?? p.to?.currency ?? null;
}

/** Lo que cambia en cada petición: movimientos de Belo y del agente, bitácora y metas. */
export async function syncLive(key: string, store: HistoryStore): Promise<void> {
  const belo = getBelo();
  const [txs, fx] = await Promise.all([belo.listTransactions(FRANCISCO_ID), belo.getFxRate(FRANCISCO_ID).catch(() => null)]);
  const rate = fx?.copPerUsdt ?? FALLBACK_RATE;
  await store.replaceLiveMovements(key, txs.map((t) => movementFromTx(key, t, rate)));

  const orchestrator = getOrchestrator();
  const operations: OperationRow[] = orchestrator.listLog(FRANCISCO_ID).map(({ proposal: p, operation: op }) => ({
    demo_key: key,
    propuesta_id: p.id,
    regla: p.ruleType,
    accion: p.action,
    monto: p.amount.amount,
    moneda: p.amount.currency,
    destino: destination(p),
    calculo: p.calculation,
    estado: op?.status ?? p.status,
    belo_ref: op?.beloRef ?? null,
    vence: p.expiresAt ?? null,
  }));
  await store.replaceOperations(key, operations);

  const goals: GoalRow[] = orchestrator.envelopes(FRANCISCO_ID).map((e) => ({
    demo_key: key,
    id: e.id,
    nombre: e.name,
    tipo: e.kind,
    saldo: e.balance,
    objetivo: e.target,
    moneda: e.currency,
    fecha_meta: e.deadline ?? null,
  }));
  await store.replaceGoals(key, goals);
}

/** Todo el historial: lo que cambia más el ejemplo del año, que se siembra una sola vez por demo. */
export async function syncHistory(key: string, store: HistoryStore = historyStore()): Promise<void> {
  await syncLive(key, store);
  if ((await store.countExample(key)) === 0) await store.addMovements(key, exampleMovements(key));
}

// Cada vez que la demo se guarda en Supabase, sus tablas se ponen al día (un gasto simulado, un pago aprobado…)
registerAfterSave((key) => syncLive(key, historyStore()));
