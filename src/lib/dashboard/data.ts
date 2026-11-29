// Arma el resumen con lo que hay en la demo: el historial de ejemplo de 2026 más los movimientos reales de
// Belo (lo que se simula en el panel aparece aquí), el presupuesto de las reglas de Laura y lo que apartó
// el agente. Debe llamarse dentro de withDemoState.
import Decimal from 'decimal.js';
import { getBelo, type Tx } from '@/lib/belo';
import { AGENT_OP_PREFIX } from '@/lib/belo/mock';
import { DEMO_START, nowIso } from '@/lib/watcher/clock';
import { getOrchestrator, lauraRules } from '@/lib/orchestrator';
import { getAssignments, getCategories } from './category-store';
import { lauraHistory2026 } from './history';
import { buildDashboard } from './summary';
import type { Dashboard, DashTx } from './types';

// Si la regla del reparto no dice cuánto es para el mes, se usa lo mismo que el seed de Laura
const DEFAULT_BUDGET = '3000000';

/** Movimiento de Belo → movimiento del resumen en pesos. Las operaciones del agente (ahorro) no son gastos. */
export function toDashTx(t: Tx, copPerUsdt: string): DashTx | null {
  if (t.status !== 'success' || t.id.startsWith(AGENT_OP_PREFIX) || t.type === 'swap') return null;
  const amount = t.amount.currency === 'USDT' ? new Decimal(t.amount.amount).times(copPerUsdt) : new Decimal(t.amount.amount);
  return {
    id: t.id,
    date: t.at,
    description: t.description ?? t.counterparty ?? 'Movimiento',
    amount: amount.toFixed(2),
    kind: t.direction === 'in' ? 'ingreso' : 'gasto',
  };
}

export async function getDashboard(userId: string): Promise<Dashboard> {
  const belo = getBelo();
  const [txs, fx] = await Promise.all([belo.listTransactions(userId), belo.getFxRate(userId).catch(() => null)]);
  const rate = fx?.copPerUsdt ?? '4000';
  const live = txs.map((t) => toDashTx(t, rate)).filter((t): t is DashTx => t !== null);

  // Lo que el agente apartó o movió con aprobación (sobres y conversiones), en pesos
  const savedByAgent = getOrchestrator()
    .listLog(userId)
    .filter(({ operation }) => operation?.status === 'success')
    .reduce((acc, { proposal: p }) => {
      if (p.action === 'transfer_belotag') return acc; // un envío a otra persona no es ahorro
      const cop = p.amount.currency === 'USDT' ? new Decimal(p.amount.amount).times(rate) : new Decimal(p.amount.amount);
      return acc.plus(cop);
    }, new Decimal(0));

  const split = lauraRules(userId).find((r) => r.type === 'income_split');
  const budget = split?.params.monthlyPesos ?? DEFAULT_BUDGET;
  // El historial de ejemplo llega hasta el día antes de que empiece la demo
  const exampleUntil = `${DEMO_START.slice(0, 10)}T00:00:00-05:00`;
  const history = lauraHistory2026(exampleUntil);

  return buildDashboard([...history, ...live], {
    year: 2026,
    now: nowIso(),
    budget,
    savedByAgent: savedByAgent.toFixed(2),
    exampleUntil,
    categories: getCategories(),
    assignments: getAssignments(),
  });
}
