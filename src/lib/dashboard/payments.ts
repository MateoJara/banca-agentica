// Historial de pagos para /historial y su CSV (D26, D28): todos los movimientos de la demo desde sus tablas
// (Supabase o memoria), los del ejemplo del año y los de Belo, con la misma categoría que usa el resumen.
// Se ven por mes y por tipo; los totales del mes cuentan lo mismo que /resumen.
import Decimal from 'decimal.js';
import { bogotaMonth } from '@/lib/engine/bogota';
import { currentDemoKey } from '@/lib/db/demo-state';
import { historyStore, type MovementRow } from '@/lib/db/history-store';
import { fallbackCategory, INCOME_SOURCES } from './categories';
import { getCategories } from './category-store';
import { dashTxFromRow } from './data';
import { syncHistory } from './sync';

export const ORIGIN_LABEL: Record<MovementRow['origen'], string> = { belo: 'Belo', agente: 'Agente', ejemplo: 'Ejemplo' };
export const MOVEMENT_STATUS: Record<string, string> = { success: 'Hecho', pending: 'En proceso', failed: 'Falló' };

export const PAYMENT_KINDS = [
  { key: 'todo', label: 'Todo' },
  { key: 'gastos', label: 'Gastos' },
  { key: 'ingresos', label: 'Ingresos' },
  { key: 'cambios', label: 'Cambios y envíos' },
] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number]['key'];

const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** ingreso o gasto del resumen, cambio de moneda o envío a su otra cuenta. */
export type PaymentGroup = 'ingreso' | 'gasto' | 'cambio' | 'envio';

export type PaymentRow = MovementRow & { group: PaymentGroup; label: string; color: string };

export type PaymentMonth = { key: string; label: string; short: string; count: number };

export type PaymentHistory = {
  rows: MovementRow[]; // todas, lo más nuevo primero (para el CSV)
  months: PaymentMonth[]; // de la más nueva a la más vieja
  month: string; // el mes que se ve ("2026-11")
  kind: PaymentKind;
  shown: PaymentRow[];
  totals: { income: string; spent: string; changed: string; sent: string }; // del mes, en pesos
  liveCount: number;
  exampleCount: number;
  storage: 'supabase' | 'memoria';
};

const AGENT_COLOR = '#a98bff';
const NEUTRAL = '#9ca3af';

export function groupOf(r: MovementRow): PaymentGroup {
  if (r.operacion === 'swap') return 'cambio';
  if (r.operacion === 'retiro') return 'envio';
  return r.tipo;
}

const monthLabel = (key: string) => `${MES_LARGO[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

/** Pone al día las tablas de la demo cargada y devuelve su historial de pagos del mes y tipo pedidos. */
export async function getPaymentHistory(opts: { month?: string; kind?: string } = {}): Promise<PaymentHistory> {
  const store = historyStore();
  const rows = await syncHistory(currentDemoKey(), store);
  const categories = getCategories();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const fallback = fallbackCategory(categories);

  const counts = new Map<string, number>();
  for (const r of rows) counts.set(bogotaMonth(r.fecha), (counts.get(bogotaMonth(r.fecha)) ?? 0) + 1);
  const months = [...counts.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, count]) => ({ key, label: monthLabel(key), short: MES_CORTO[Number(key.slice(5, 7)) - 1], count }));
  const month = months.find((m) => m.key === opts.month)?.key ?? months[0]?.key ?? '';
  const kind = PAYMENT_KINDS.find((k) => k.key === opts.kind)?.key ?? 'todo';

  const inMonth = rows.filter((r) => bogotaMonth(r.fecha) === month);
  const sum = (list: MovementRow[]) => list.reduce((acc, r) => acc.plus(r.monto_cop), new Decimal(0)).toFixed(2);
  const counted = inMonth.filter((r) => dashTxFromRow(r) !== null);
  const totals = {
    income: sum(counted.filter((r) => r.tipo === 'ingreso')),
    spent: sum(counted.filter((r) => r.tipo === 'gasto')),
    changed: sum(inMonth.filter((r) => groupOf(r) === 'cambio' && r.moneda === 'USDT')), // solo de dólares a pesos
    sent: sum(inMonth.filter((r) => groupOf(r) === 'envio')),
  };

  const shown = inMonth
    .map((r): PaymentRow => {
      const group = groupOf(r);
      if (group === 'cambio') return { ...r, group, label: r.moneda === 'USDT' ? 'Cambio de dólares a pesos' : 'Cambio de pesos a dólares', color: NEUTRAL };
      if (group === 'envio') return { ...r, group, label: 'A tu otra cuenta', color: NEUTRAL };
      if (r.origen === 'agente') return { ...r, group, label: 'Lo movió el agente', color: AGENT_COLOR };
      if (group === 'ingreso') {
        const source = INCOME_SOURCES.find((s) => s.id === r.fuente) ?? INCOME_SOURCES[INCOME_SOURCES.length - 1];
        return { ...r, group, label: source.label, color: source.color };
      }
      const cat = (r.categoria && byId.get(r.categoria)) || fallback;
      return { ...r, group, label: cat.label, color: cat.color };
    })
    .filter((r) => kind === 'todo' || (kind === 'gastos' ? r.group === 'gasto' : kind === 'ingresos' ? r.group === 'ingreso' : r.group === 'cambio' || r.group === 'envio'));

  const exampleCount = rows.filter((r) => r.origen === 'ejemplo').length;
  return { rows, months, month, kind, shown, totals, liveCount: rows.length - exampleCount, exampleCount, storage: store.kind };
}

// Una celda que empieza con =, +, - o @ se escapa con ' para que Excel no la tome como fórmula
const cell = (v: string | null) => {
  const s = v ?? '';
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

const OPERATION_LABEL: Record<string, string> = { swap: 'cambio', retiro: 'envio a otra cuenta', transfer: 'transferencia' };

/** CSV del historial de pagos completo (con BOM lo pone la ruta). */
export function paymentsCsv(rows: readonly MovementRow[]): string {
  const head = ['fecha', 'descripcion', 'tipo', 'monto', 'moneda', 'monto_en_pesos', 'categoria_o_fuente', 'contraparte', 'estado', 'origen', 'operacion'];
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
      OPERATION_LABEL[r.operacion] ?? r.operacion,
    ].map(cell).join(','),
  );
  return [head.join(','), ...lines].join('\r\n') + '\r\n';
}
