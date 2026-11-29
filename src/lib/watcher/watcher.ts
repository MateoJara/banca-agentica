// H-03 Vigía: compara los movimientos y el saldo con lo que ya vio y emite eventos para el motor.
// No decide nada de plata: solo avisa (gasto, ingreso, saldo quieto, hora del lote de redondeo).
import Decimal from 'decimal.js';
import type { WatchEvent } from '@/contratos';
import type { Balance, Tx } from '@/lib/belo';
import { AGENT_OP_PREFIX } from '@/lib/belo/mock';
import { bogotaDay } from '@/lib/engine/bogota';

export type WatcherConfig = {
  idleHours: string; // de la regla idle_balance, p. ej. "4"
  batchAt: string; // de la regla round_up, p. ej. "20:00" (hora de Bogotá)
};

export const DEFAULT_WATCHER_CONFIG: WatcherConfig = { idleHours: '4', batchAt: '20:00' };

// Lo que el vigía recuerda entre corridas
export type WatcherMemory = {
  seenTxIds: Set<string>;
  idleEmittedFor?: string; // idleSince del último saldo_ocioso emitido (uno por periodo quieto)
  batchEmittedDay?: string; // día del último lote de redondeo emitido
};

export type WatchInput = {
  now: string; // reloj simulado, ISO 8601
  transactions: Tx[];
  balances: Balance[];
  config: WatcherConfig;
};

// Los movimientos que crea el propio agente (conversiones o envíos aprobados) no son gastos de Francisco
const isFranciscoMovement = (t: Tx) => t.status === 'success' && !t.id.startsWith(AGENT_OP_PREFIX);

// Memoria inicial: lo que ya existe al arrancar no se reporta como nuevo
export function initialMemory(transactions: Tx[]): WatcherMemory {
  return { seenTxIds: new Set(transactions.map((t) => t.id)) };
}

// Corre una vez: devuelve los eventos nuevos y actualiza la memoria
export function runWatch(input: WatchInput, memory: WatcherMemory): WatchEvent[] {
  const { now, transactions, balances, config } = input;
  const events: WatchEvent[] = [];
  const nowMs = Date.parse(now);

  // 1. Gastos e ingresos nuevos, en orden de llegada
  const fresh = transactions
    .filter((t) => !memory.seenTxIds.has(t.id) && isFranciscoMovement(t))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const t of fresh) {
    events.push({
      kind: t.direction === 'out' ? 'expense_detected' : 'income_detected',
      txId: t.id,
      amount: t.amount,
      at: t.at,
    });
  }
  for (const t of transactions) memory.seenTxIds.add(t.id);

  // 2. Saldo quieto: desde el último movimiento de Francisco, una sola vez por periodo
  const movements = transactions.filter(isFranciscoMovement);
  const colt = balances.find((b) => b.currency === 'COLt');
  if (movements.length > 0 && colt) {
    const last = movements.reduce((a, b) => (Date.parse(b.at) > Date.parse(a.at) ? b : a));
    const idleMs = new Decimal(config.idleHours).mul(3600_000).toNumber();
    if (nowMs - Date.parse(last.at) >= idleMs && memory.idleEmittedFor !== last.at) {
      events.push({ kind: 'idle_balance', available: { amount: colt.available, currency: 'COLt' }, idleSince: last.at });
      memory.idleEmittedFor = last.at;
    }
  }

  // 3. Lote diario de redondeo: al pasar la hora del lote, una vez por día
  const day = bogotaDay(now);
  const batchMs = Date.parse(`${day}T${config.batchAt}:00-05:00`);
  if (nowMs >= batchMs && memory.batchEmittedDay !== day) {
    events.push({ kind: 'round_up_batch', at: now });
    memory.batchEmittedDay = day;
  }

  return events;
}
