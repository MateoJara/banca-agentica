// Lleva el historial de pagos, la bitácora del agente y las metas de la demo a sus tablas (D26, D28). Corre después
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
import { categorize, type Category, incomeSource } from './categories';
import { getAssignments, getCategories } from './category-store';
import { EXAMPLE_ID_PREFIX, franciscoExampleYear } from './history';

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

/** El historial de ejemplo de 2026 como filas, en su moneda y en pesos (siempre las mismas: el generador tiene semilla). */
export function exampleMovements(key: string, categories: readonly Category[] = getCategories()): MovementRow[] {
  const assignments = getAssignments();
  return franciscoExampleYear(EXAMPLE_UNTIL).map((t) => {
    const isSpend = t.kind === 'gasto' && t.operation === 'transfer';
    return {
      demo_key: key,
      id: t.id,
      fecha: t.date,
      descripcion: t.description,
      tipo: t.kind,
      monto: t.amount,
      moneda: t.currency,
      monto_cop: t.amountCop,
      categoria: isSpend ? (assignments[t.id] ?? categorize(t.description, categories)) : null,
      fuente: t.kind === 'ingreso' ? incomeSource(t.description) : null,
      contraparte: t.counterparty,
      operacion: t.operation,
      estado: 'success',
      origen: 'ejemplo',
    };
  });
}

/**
 * Nombre legible del movimiento del agente ("Pago de Internet", "Envío a Mamá") a partir de su propuesta. Belo
 * solo guarda "Envío a @belotag"; con esto el resumen lo pone en la categoría que es.
 */
export function agentDescription(p: Proposal): string | null {
  if (p.action !== 'transfer_belotag') return null;
  if (p.inputs.bill) return `Pago de ${p.inputs.bill}`;
  if (p.inputs.kind === 'split' && p.inputs.contact) return `Tu parte de la cuenta con ${p.inputs.contact}`;
  if (p.inputs.issuer) return `Factura de ${p.inputs.issuer}`;
  if (p.inputs.contact) return `Envío a ${p.inputs.contact}`;
  return null;
}

function destination(p: Proposal): string | null {
  return p.to?.belotag ?? p.to?.envelopeId ?? p.to?.currency ?? null;
}

/** Lo que cambia en cada petición: movimientos de Belo y del agente, bitácora y metas. */
export async function syncLive(key: string, store: HistoryStore): Promise<void> {
  const belo = getBelo();
  const [txs, fx] = await Promise.all([belo.listTransactions(FRANCISCO_ID), belo.getFxRate(FRANCISCO_ID).catch(() => null)]);
  const rate = fx?.copPerUsdt ?? FALLBACK_RATE;
  const orchestrator = getOrchestrator();
  // Cada operación del agente con el nombre de su propuesta (y su categoría)
  const names = new Map<string, string>();
  for (const { proposal, operation } of orchestrator.listLog(FRANCISCO_ID)) {
    const name = operation?.beloRef ? agentDescription(proposal) : null;
    if (name) names.set(operation!.beloRef!, name);
  }
  await store.replaceLiveMovements(
    key,
    txs.map((t) => {
      const row = movementFromTx(key, t, rate);
      const name = names.get(t.id);
      return name ? { ...row, descripcion: name, categoria: row.tipo === 'gasto' ? categorize(name) : row.categoria } : row;
    }),
  );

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

/** La categoría que le toca a una fila con las categorías de Francisco (las que movió a mano ganan). */
function expectedCategory(r: MovementRow, categories: readonly Category[], assignments: Record<string, string>): string | null {
  if (r.categoria === null) return null; // ingresos, cambios de moneda y envíos a su otra cuenta
  const manual = assignments[r.id];
  return manual && categories.some((c) => c.id === manual) ? manual : categorize(r.descripcion, categories);
}

/**
 * Todo el historial: lo que cambia más el ejemplo del año, que se siembra una vez por demo (y otra vez si el
 * ejemplo cambió de versión). Devuelve las filas, lo más nuevo primero, con la categoría al día: si Francisco
 * cambió sus categorías, las filas afectadas se guardan de nuevo.
 */
export async function syncHistory(key: string, store: HistoryStore = historyStore()): Promise<MovementRow[]> {
  await syncLive(key, store);
  const expected = exampleMovements(key);
  const [all, current] = await Promise.all([store.countExample(key), store.countExample(key, EXAMPLE_ID_PREFIX)]);
  if (all !== expected.length || current !== expected.length) await store.replaceExample(key, expected);

  const rows = await store.listMovements(key);
  const categories = getCategories();
  const assignments = getAssignments();
  const changed: MovementRow[] = [];
  const fixed = rows.map((r) => {
    const categoria = expectedCategory(r, categories, assignments);
    if (categoria === r.categoria) return r;
    const row = { ...r, categoria };
    changed.push(row);
    return row;
  });
  if (changed.length > 0) await store.updateMovements(key, changed);
  return fixed;
}

// Cada vez que la demo se guarda en Supabase, sus tablas se ponen al día (un gasto simulado, un pago aprobado…)
registerAfterSave((key) => syncLive(key, historyStore()));
