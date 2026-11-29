// Arma el resumen con el historial de pagos (D26): las tablas de movimientos (Supabase o memoria) traen el
// ejemplo de 2026 y lo del Belo simulado (lo que se simula en el panel aparece aquí); más el presupuesto de
// las reglas de Francisco y lo que apartó el agente. Debe llamarse dentro de withDemoState.
import Decimal from 'decimal.js';
import { getBelo, type Tx } from '@/lib/belo';
import { currentDemoKey } from '@/lib/db/demo-state';
import { historyStore, type MovementRow } from '@/lib/db/history-store';
import { nowIso } from '@/lib/watcher/clock';
import { getOrchestrator, franciscoRules } from '@/lib/orchestrator';
import { getAssignments, getCategories } from './category-store';
import { buildDashboard } from './summary';
import { EXAMPLE_UNTIL, syncHistory } from './sync';
import type { Dashboard, DashTx } from './types';

// Si la regla del reparto no dice cuánto es para el mes, se usa lo mismo que el seed de Francisco
const DEFAULT_BUDGET = '3000000';

/**
 * Movimiento de Belo → movimiento del resumen en pesos. Los cambios de moneda no son gastos; los envíos y pagos
 * que hizo el agente con aprobación sí (la plata salió de la cuenta).
 */
export function toDashTx(t: Tx, copPerUsdt: string): DashTx | null {
  if (t.status !== 'success' || t.type === 'swap') return null;
  const amount = t.amount.currency === 'USDT' ? new Decimal(t.amount.amount).times(copPerUsdt) : new Decimal(t.amount.amount);
  return {
    id: t.id,
    date: t.at,
    description: t.description ?? t.counterparty ?? 'Movimiento',
    amount: amount.toFixed(2),
    kind: t.direction === 'in' ? 'ingreso' : 'gasto',
  };
}

/** Fila del historial de pagos (Supabase o memoria) → movimiento del resumen, con las mismas reglas que toDashTx. */
export function dashTxFromRow(r: MovementRow): DashTx | null {
  // Los cambios de moneda y los envíos a su otra cuenta no son ingresos ni gastos. Los envíos y pagos que hizo
  // el agente con aprobación sí son gastos: antes se dejaban fuera y el resumen no mostraba esa plata.
  if (r.estado !== 'success' || r.operacion === 'swap' || r.operacion === 'retiro') return null;
  return {
    id: r.id,
    date: r.fecha,
    description: r.descripcion,
    amount: new Decimal(r.monto_cop).toFixed(2),
    kind: r.tipo,
    ...(r.origen === 'ejemplo' ? { example: true } : {}),
  };
}

export async function getDashboard(userId: string): Promise<Dashboard> {
  // D26: el historial de pagos vive en sus tablas (Supabase o memoria). Se pone al día y se lee de ahí.
  const key = currentDemoKey();
  const rows = await syncHistory(key, historyStore());
  const movements = rows.map(dashTxFromRow).filter((t): t is DashTx => t !== null);

  const belo = getBelo();
  const fx = await belo.getFxRate(userId).catch(() => null);
  const rate = fx?.copPerUsdt ?? '4000';
  // Lo que el agente apartó o movió con aprobación (sobres y conversiones), en pesos
  const savedByAgent = getOrchestrator()
    .listLog(userId)
    .filter(({ operation }) => operation?.status === 'success')
    .reduce((acc, { proposal: p }) => {
      if (p.action === 'transfer_belotag') return acc; // un envío a otra persona no es ahorro
      const cop = p.amount.currency === 'USDT' ? new Decimal(p.amount.amount).times(rate) : new Decimal(p.amount.amount);
      return acc.plus(cop);
    }, new Decimal(0));

  const split = franciscoRules(userId).find((r) => r.type === 'income_split');
  const budget = split?.params.monthlyPesos ?? DEFAULT_BUDGET;

  return buildDashboard(movements, {
    year: 2026,
    now: nowIso(),
    budget,
    savedByAgent: savedByAgent.toFixed(2),
    exampleUntil: EXAMPLE_UNTIL,
    categories: getCategories(),
    assignments: getAssignments(),
  });
}
