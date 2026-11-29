// Historial de pagos para /historial y su CSV (D26): los movimientos de la demo desde sus tablas
// (Supabase o memoria). Lo de Belo y del agente primero; el historial de ejemplo del año va aparte.
import Decimal from 'decimal.js';
import { currentDemoKey } from '@/lib/db/demo-state';
import { historyStore, type MovementRow } from '@/lib/db/history-store';
import { syncHistory } from './sync';

export const ORIGIN_LABEL: Record<MovementRow['origen'], string> = { belo: 'Belo', agente: 'Agente', ejemplo: 'Ejemplo' };
export const MOVEMENT_STATUS: Record<string, string> = { success: 'Hecho', pending: 'En proceso', failed: 'Falló' };

export type PaymentHistory = { rows: MovementRow[]; live: MovementRow[]; exampleCount: number; storage: 'supabase' | 'memoria' };

/** Pone al día las tablas de la demo cargada y devuelve su historial de pagos (lo más nuevo primero). */
export async function getPaymentHistory(): Promise<PaymentHistory> {
  const key = currentDemoKey();
  const store = historyStore();
  await syncHistory(key, store);
  const rows = await store.listMovements(key);
  const live = rows.filter((r) => r.origen !== 'ejemplo');
  return { rows, live, exampleCount: rows.length - live.length, storage: store.kind };
}

// Una celda que empieza con =, +, - o @ se escapa con ' para que Excel no la tome como fórmula
const cell = (v: string | null) => {
  const s = v ?? '';
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV del historial de pagos completo (con BOM lo pone la ruta). */
export function paymentsCsv(rows: readonly MovementRow[]): string {
  const head = ['fecha', 'descripcion', 'tipo', 'monto', 'moneda', 'monto_en_pesos', 'categoria_o_fuente', 'contraparte', 'estado', 'origen'];
  const lines = rows.map((r) =>
    [
      r.fecha,
      r.descripcion,
      r.tipo,
      new Decimal(r.monto).toFixed(2),
      r.moneda,
      new Decimal(r.monto_cop).toFixed(2),
      r.categoria ?? r.fuente,
      r.contraparte,
      MOVEMENT_STATUS[r.estado] ?? r.estado,
      ORIGIN_LABEL[r.origen],
    ].map(cell).join(','),
  );
  return [head.join(','), ...lines].join('\r\n') + '\r\n';
}
