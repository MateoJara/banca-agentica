// H-03 Vigía y controles de la demo (issue #4). Firmas iguales a las de src/app/panel/demo.ts de P4,
// para que el panel solo cambie el import.
// En Vercel Hobby no hay cron por minuto: el vigía corre al adelantar el reloj, al simular un movimiento
// y cuando entra un mensaje (runWatcher), según la decisión D9.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { Currency, WatchEvent } from '@/contratos';
import { getBelo, getBeloMock, FRANCISCO_ID, type Balance, type FxRate, type Tx } from '@/lib/belo';
import { registerDemoPart } from '@/lib/db/demo-state';
import { watcherConfigFromRules } from '@/lib/rules/store';
import { advance, nowIso, resetClock } from './clock';
import { DEFAULT_WATCHER_CONFIG, initialMemory, runWatch, type WatcherConfig, type WatcherMemory } from './watcher';

export { DEMO_START, MAX_ADVANCE_HOURS, nowIso } from './clock';
export { runWatch, initialMemory, type WatcherConfig, type WatcherMemory } from './watcher';

const MAX_EVENTS = 50;

type WatcherState = { memory?: WatcherMemory; events: WatchEvent[]; config: WatcherConfig };
const globalForWatcher = globalThis as unknown as { demoWatcher?: WatcherState };

function state(): WatcherState {
  globalForWatcher.demoWatcher ??= { events: [], config: { ...DEFAULT_WATCHER_CONFIG } };
  return globalForWatcher.demoWatcher;
}

// Estado compartido entre instancias (lib/db/demo-state). El Set se guarda como arreglo.
type WatcherDump = {
  memory?: { seenTxIds: string[]; idleEmittedFor?: string; batchEmittedDay?: string };
  events: WatchEvent[];
  config: WatcherConfig;
};
registerDemoPart('watcher', {
  dump: (): WatcherDump => {
    const s = state();
    const m = s.memory;
    return structuredClone({
      memory: m && { seenTxIds: [...m.seenTxIds], idleEmittedFor: m.idleEmittedFor, batchEmittedDay: m.batchEmittedDay },
      events: s.events,
      config: s.config,
    });
  },
  load: (data) => {
    const d = data as WatcherDump | undefined;
    if (!d) {
      globalForWatcher.demoWatcher = undefined;
      return;
    }
    const c = structuredClone(d);
    globalForWatcher.demoWatcher = {
      memory: c.memory && { ...c.memory, seenTxIds: new Set(c.memory.seenTxIds) },
      events: c.events,
      config: c.config,
    };
  },
});

// Corre el vigía sobre los movimientos y saldos de Belo (por MCP si BELO_MODE=mcp). Devuelve solo lo nuevo.
export async function runWatcher(userId: string = FRANCISCO_ID): Promise<WatchEvent[]> {
  const belo = getBelo();
  const [transactions, balances] = await Promise.all([belo.listTransactions(userId), belo.getBalances(userId)]);
  const s = state();
  s.memory ??= initialMemory(transactions);
  // Las horas quietas y la hora del lote salen de las reglas activas que Francisco edita en /reglas
  const fromRules = watcherConfigFromRules(userId);
  const config: WatcherConfig = {
    idleHours: fromRules.idleHours ?? s.config.idleHours,
    batchAt: fromRules.batchAt ?? s.config.batchAt,
  };
  const events = runWatch({ now: nowIso(), transactions, balances, config }, s.memory);
  // Historial para el panel: más reciente primero
  s.events = [...[...events].reverse(), ...s.events].slice(0, MAX_EVENTS);
  return events;
}

// Para cuando Francisco cambie su regla ("deja quieto 6 h", lote a las 21:00)
export function setWatcherConfig(config: Partial<WatcherConfig>): void {
  Object.assign(state().config, config);
}

export async function resetDemo(): Promise<void> {
  getBeloMock().reset(FRANCISCO_ID);
  resetClock();
  globalForWatcher.demoWatcher = undefined;
}

export async function getClock(): Promise<string> {
  return nowIso();
}

export async function advanceClock(hours: number): Promise<WatchEvent[]> {
  advance(hours);
  return runWatcher();
}

// Monto: decimal positivo con hasta 2 decimales, como string (nunca number)
export const simulateInputSchema = z.object({
  kind: z.enum(['expense', 'income']),
  amount: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Monto inválido: usa solo números, p. ej. 45000'),
  currency: z.enum(['COLt', 'USDT']).default('COLt'),
  description: z.string().trim().max(60).optional(),
  counterparty: z.string().trim().regex(/^@[a-z0-9._-]{2,30}$/).optional(),
});

// El pago del cliente de Francisco (paso 1 de la demo o el panel con "Pago Northwind") llega de @northwind, como en su
// historial de ejemplo: así el historial por persona lo cuenta.
function counterpartyFor(p: z.output<typeof simulateInputSchema>): string | undefined {
  if (p.counterparty) return p.counterparty;
  return p.kind === 'income' && /northwind/i.test(p.description ?? '') ? '@northwind' : undefined;
}
export type SimulateInput = z.input<typeof simulateInputSchema>;

// Crea un movimiento en el mock (mueve el saldo) y corre el vigía
export async function simulateTransaction(input: SimulateInput): Promise<WatchEvent[]> {
  const parsed = simulateInputSchema.parse(input);
  if (new Decimal(parsed.amount).lte(0)) throw new Error('El monto debe ser mayor que cero');
  const s = state();
  // El vigía tiene que conocer lo previo antes del movimiento nuevo, para reportarlo como nuevo
  if (!s.memory) await runWatcher();
  getBeloMock().addTransaction(FRANCISCO_ID, {
    direction: parsed.kind === 'expense' ? 'out' : 'in',
    amount: { amount: new Decimal(parsed.amount).toFixed(2), currency: parsed.currency as Currency },
    description: parsed.description || (parsed.kind === 'expense' ? 'Gasto simulado' : 'Ingreso simulado'),
    counterparty: counterpartyFor(parsed),
    at: nowIso(),
  });
  return runWatcher();
}

// El panel sube o baja el dólar del mock y corre el vigía (las alertas de tasa llegan en la fase 3)
export const dollarRateSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/\./g, '').replace(',', '.')) // admite "4.200" y "4200,50"
  .pipe(z.string().regex(/^\d{3,5}(\.\d{1,2})?$/, 'La tasa va en pesos por dólar, por ejemplo 4200'));

export async function setDollarRate(copPerUsdt: string): Promise<WatchEvent[]> {
  const fx = getBeloMock().setFxRate(FRANCISCO_ID, dollarRateSchema.parse(copPerUsdt));
  const events = await runWatcher();
  const event: WatchEvent = { kind: 'fx_rate', copPerUsdt: fx.copPerUsdt, avg30d: fx.avg30d, at: fx.at };
  state().events = [event, ...state().events].slice(0, MAX_EVENTS);
  return [...events, event];
}

export type DemoSnapshot = {
  clock: string;
  fx: FxRate;
  balances: Balance[];
  transactions: Tx[]; // más reciente primero
  events: WatchEvent[]; // más reciente primero
};

export async function getDemoSnapshot(): Promise<DemoSnapshot> {
  const belo = getBeloMock();
  const [balances, txs, fx] = await Promise.all([
    belo.getBalances(FRANCISCO_ID),
    belo.listTransactions(FRANCISCO_ID),
    belo.getFxRate(FRANCISCO_ID),
  ]);
  const transactions = txs.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { clock: nowIso(), fx, balances, transactions, events: structuredClone(state().events) };
}
