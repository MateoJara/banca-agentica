// Controles del panel de demo (H-50).
// Versión simulada local con las firmas pedidas a P1 en el issue #4. Cuando lib/belo y lib/watcher
// expongan las funciones reales, solo se cambia este archivo; page.tsx y actions.ts no se tocan.
// Pendiente de P1: que simulateTransaction mueva el saldo del mock y que advanceClock corra el vigía.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Currency, Money, WatchEvent } from '@/contratos';
import { getBeloMock, LAURA_ID, type Balance, type Tx } from '@/lib/belo';
import { resetOrchestrator } from '@/lib/orchestrator';

// Hora de inicio de la demo: la mañana del sábado de Laura, después del pago del arriendo
export const DEMO_START = '2026-11-28T09:00:00-05:00';
export const MAX_ADVANCE_HOURS = 48;

type PanelState = {
  clock: number; // epoch ms
  simulated: Tx[]; // movimientos creados desde el panel
  events: WatchEvent[]; // lo que el panel le avisó al vigía, más reciente primero
  seq: number;
};

function initialState(): PanelState {
  return { clock: Date.parse(DEMO_START), simulated: [], events: [], seq: 0 };
}

// Un solo estado por proceso, igual que el BeloMock, para que se comparta entre peticiones
const globalForPanel = globalThis as unknown as { panelDemo?: PanelState };
function state(): PanelState {
  globalForPanel.panelDemo ??= initialState();
  return globalForPanel.panelDemo;
}

// Hora en Colombia (UTC-5, sin horario de verano) con offset explícito
function toBogotaIso(ms: number): string {
  return new Date(ms - 5 * 3600_000).toISOString().replace(/\.\d{3}Z$/, '-05:00');
}

// Monto: decimal positivo con hasta 2 decimales, como string (nunca number)
export const simulateInputSchema = z.object({
  kind: z.enum(['expense', 'income']),
  amount: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Monto inválido: usa solo números, p. ej. 45000'),
  currency: z.enum(['COLt', 'USDT']).default('COLt'),
  description: z.string().trim().max(60).optional(),
});
export type SimulateInput = z.input<typeof simulateInputSchema>;

export async function resetDemo(): Promise<void> {
  getBeloMock().reset(LAURA_ID);
  resetOrchestrator(); // propuestas y operaciones (criterio de H-50)
  globalForPanel.panelDemo = initialState();
}

export async function getClock(): Promise<string> {
  return toBogotaIso(state().clock);
}

export async function advanceClock(hours: number): Promise<WatchEvent[]> {
  if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_ADVANCE_HOURS) {
    throw new Error(`Las horas deben estar entre 0 y ${MAX_ADVANCE_HOURS}`);
  }
  state().clock += Math.round(hours * 3600_000);
  // Sin vigía todavía (H-03): no se detecta nada al adelantar
  return [];
}

export async function simulateTransaction(input: SimulateInput): Promise<WatchEvent[]> {
  const parsed = simulateInputSchema.parse(input);
  const value = new Decimal(parsed.amount);
  if (value.lte(0)) throw new Error('El monto debe ser mayor que cero');

  const s = state();
  s.seq += 1;
  const at = toBogotaIso(s.clock);
  const amount: Money = { amount: value.toFixed(2), currency: parsed.currency as Currency };
  const tx: Tx = {
    id: `sim-${String(s.seq).padStart(3, '0')}`,
    type: 'transfer',
    direction: parsed.kind === 'expense' ? 'out' : 'in',
    amount,
    description: parsed.description || (parsed.kind === 'expense' ? 'Gasto simulado' : 'Ingreso simulado'),
    status: 'success',
    at,
  };
  s.simulated.unshift(tx);

  const event: WatchEvent = {
    kind: parsed.kind === 'expense' ? 'expense_detected' : 'income_detected',
    txId: tx.id,
    amount,
    at,
  };
  s.events.unshift(event);
  return [event];
}

export type DemoSnapshot = {
  clock: string;
  balances: Balance[];
  transactions: Tx[]; // del mock y simulados, más reciente primero
  events: WatchEvent[];
};

export async function getDemoSnapshot(): Promise<DemoSnapshot> {
  const belo = getBeloMock();
  const s = state();
  const [balances, mockTxs] = await Promise.all([
    belo.getBalances(LAURA_ID),
    belo.listTransactions(LAURA_ID),
  ]);
  const transactions = [...s.simulated, ...mockTxs].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { clock: toBogotaIso(s.clock), balances, transactions, events: structuredClone(s.events) };
}
