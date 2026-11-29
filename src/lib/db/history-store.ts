// Historial de pagos, operaciones del agente y metas en tablas propias (migración 007, D26 y D28). Con Supabase
// van a las tablas movimientos, operaciones_agente y metas; sin llaves (local, pruebas) a la memoria del
// proceso, con la misma interfaz. Montos siempre como string decimal: al leer se piden como texto (::text).
import type { SupabaseClient } from '@supabase/supabase-js';
import { getDb } from './client';

export type MovementOrigin = 'ejemplo' | 'belo' | 'agente';

export type MovementRow = {
  demo_key: string;
  id: string;
  fecha: string; // ISO 8601
  descripcion: string;
  tipo: 'ingreso' | 'gasto';
  monto: string;
  moneda: 'COLt' | 'USDT';
  monto_cop: string;
  categoria: string | null;
  fuente: string | null;
  contraparte: string | null;
  operacion: string; // transfer, swap…
  estado: string; // success, pending, failed…
  origen: MovementOrigin;
};

export type OperationRow = {
  demo_key: string;
  propuesta_id: string;
  regla: string;
  accion: string;
  monto: string;
  moneda: 'COLt' | 'USDT';
  destino: string | null;
  calculo: string;
  estado: string;
  belo_ref: string | null;
  vence: string | null;
};

export type GoalRow = {
  demo_key: string;
  id: string;
  nombre: string;
  tipo: string;
  saldo: string;
  objetivo: string | null;
  moneda: 'COLt' | 'USDT';
  fecha_meta: string | null;
};

export interface HistoryStore {
  /** Cuántos movimientos de ejemplo tiene la demo (con `idPrefix`, solo los de esa versión del ejemplo). */
  countExample(key: string, idPrefix?: string): Promise<number>;
  addMovements(key: string, rows: MovementRow[]): Promise<void>;
  /** Cambia todo el ejemplo de la demo por `rows` (borra el viejo). */
  replaceExample(key: string, rows: MovementRow[]): Promise<void>;
  /** Guarda de nuevo filas que ya existen (por ejemplo, con otra categoría). */
  updateMovements(key: string, rows: MovementRow[]): Promise<void>;
  /** Deja los movimientos reales (belo y agente) iguales a `rows`: actualiza, agrega y quita los que ya no están. */
  replaceLiveMovements(key: string, rows: MovementRow[]): Promise<void>;
  listMovements(key: string): Promise<MovementRow[]>;
  replaceOperations(key: string, rows: OperationRow[]): Promise<void>;
  listOperations(key: string): Promise<OperationRow[]>;
  replaceGoals(key: string, rows: GoalRow[]): Promise<void>;
  listGoals(key: string): Promise<GoalRow[]>;
  readonly kind: 'supabase' | 'memoria';
}

const MOV_COLUMNS =
  'demo_key, id, fecha, descripcion, tipo, monto::text, moneda, monto_cop::text, categoria, fuente, contraparte, operacion, estado, origen';
const OP_COLUMNS = 'demo_key, propuesta_id, regla, accion, monto::text, moneda, destino, calculo, estado, belo_ref, vence';
const GOAL_COLUMNS = 'demo_key, id, nombre, tipo, saldo::text, objetivo::text, moneda, fecha_meta';
// PostgREST devuelve hasta 1.000 filas por defecto; un año de ejemplo más la demo cabe de sobra en esto
const MAX_ROWS = 5000;

// "in (...)" de PostgREST: cada valor entre comillas dobles, escapando comillas y barras
const inList = (values: string[]) => `(${values.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')})`;

function fail(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`Supabase (${what}): ${error.message}`);
}

/** PostgREST devuelve timestamptz en UTC ("…+00:00"): se deja en ISO con Z para que Date.parse lo lea igual. */
const iso = (v: string) => new Date(v).toISOString();

export function supabaseHistoryStore(db: SupabaseClient): HistoryStore {
  // Cambia el conjunto de filas de una demo por `rows`: upsert de las que hay y borra las demás
  async function replace(table: string, key: string, idColumn: string, rows: object[], ids: string[], origins?: string[]) {
    if (rows.length > 0) {
      const { error } = await db.from(table).upsert(rows.map((r) => ({ ...r, actualizado: new Date().toISOString() })), { onConflict: `demo_key,${idColumn}` });
      fail(`guardar ${table}`, error);
    }
    let del = db.from(table).delete().eq('demo_key', key);
    if (origins) del = del.in('origen', origins);
    if (ids.length > 0) del = del.not(idColumn, 'in', inList(ids));
    const { error } = await del;
    fail(`limpiar ${table}`, error);
  }

  async function upsertMovements(rows: MovementRow[]) {
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((r) => ({ ...r, actualizado: new Date().toISOString() }));
      const { error } = await db.from('movimientos').upsert(chunk, { onConflict: 'demo_key,id' });
      fail('guardar movimientos', error);
    }
  }

  return {
    kind: 'supabase',
    async countExample(key, idPrefix) {
      let q = db.from('movimientos').select('id', { count: 'exact', head: true }).eq('demo_key', key).eq('origen', 'ejemplo');
      if (idPrefix) q = q.like('id', `${idPrefix}%`);
      const { count, error } = await q;
      fail('contar movimientos de ejemplo', error);
      return count ?? 0;
    },
    async addMovements(_key, rows) {
      await upsertMovements(rows);
    },
    async replaceExample(key, rows) {
      const { error } = await db.from('movimientos').delete().eq('demo_key', key).eq('origen', 'ejemplo');
      fail('borrar el ejemplo viejo', error);
      await upsertMovements(rows);
    },
    async updateMovements(_key, rows) {
      await upsertMovements(rows);
    },
    replaceLiveMovements(key, rows) {
      return replace('movimientos', key, 'id', rows, rows.map((r) => r.id), ['belo', 'agente']);
    },
    async listMovements(key) {
      const { data, error } = await db.from('movimientos').select(MOV_COLUMNS).eq('demo_key', key).order('fecha', { ascending: false }).range(0, MAX_ROWS - 1);
      fail('leer movimientos', error);
      return ((data ?? []) as unknown as MovementRow[]).map((r) => ({ ...r, fecha: iso(r.fecha) }));
    },
    replaceOperations(key, rows) {
      return replace('operaciones_agente', key, 'propuesta_id', rows, rows.map((r) => r.propuesta_id));
    },
    async listOperations(key) {
      const { data, error } = await db.from('operaciones_agente').select(OP_COLUMNS).eq('demo_key', key).order('vence', { ascending: false });
      fail('leer operaciones', error);
      return ((data ?? []) as unknown as OperationRow[]).map((r) => ({ ...r, vence: r.vence ? iso(r.vence) : null }));
    },
    replaceGoals(key, rows) {
      return replace('metas', key, 'id', rows, rows.map((r) => r.id));
    },
    async listGoals(key) {
      const { data, error } = await db.from('metas').select(GOAL_COLUMNS).eq('demo_key', key).order('id');
      fail('leer metas', error);
      return (data ?? []) as unknown as GoalRow[];
    },
  };
}

/** Misma interfaz en memoria: local sin Supabase y pruebas. */
export function memoryHistoryStore(): HistoryStore & { tables: { movimientos: MovementRow[]; operaciones: OperationRow[]; metas: GoalRow[] } } {
  const tables = { movimientos: [] as MovementRow[], operaciones: [] as OperationRow[], metas: [] as GoalRow[] };
  const byKey = <T extends { demo_key: string }>(list: T[], key: string) => list.filter((r) => r.demo_key === key);
  const upsert = (rows: MovementRow[]) => {
    const ids = new Set(rows.map((r) => `${r.demo_key}\u0000${r.id}`));
    tables.movimientos = [...tables.movimientos.filter((m) => !ids.has(`${m.demo_key}\u0000${m.id}`)), ...structuredClone(rows)];
  };
  return {
    kind: 'memoria',
    tables,
    async countExample(key, idPrefix) {
      return byKey(tables.movimientos, key).filter((r) => r.origen === 'ejemplo' && (!idPrefix || r.id.startsWith(idPrefix))).length;
    },
    async addMovements(_key, rows) {
      upsert(rows);
    },
    async replaceExample(key, rows) {
      tables.movimientos = tables.movimientos.filter((m) => m.demo_key !== key || m.origen !== 'ejemplo');
      upsert(rows);
    },
    async updateMovements(_key, rows) {
      upsert(rows);
    },
    async replaceLiveMovements(key, rows) {
      tables.movimientos = [...tables.movimientos.filter((m) => m.demo_key !== key || m.origen === 'ejemplo'), ...structuredClone(rows)];
    },
    async listMovements(key) {
      return structuredClone(byKey(tables.movimientos, key)).sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
    },
    async replaceOperations(key, rows) {
      tables.operaciones = [...tables.operaciones.filter((r) => r.demo_key !== key), ...structuredClone(rows)];
    },
    async listOperations(key) {
      return structuredClone(byKey(tables.operaciones, key));
    },
    async replaceGoals(key, rows) {
      tables.metas = [...tables.metas.filter((r) => r.demo_key !== key), ...structuredClone(rows)];
    },
    async listGoals(key) {
      return structuredClone(byKey(tables.metas, key));
    },
  };
}

const globalForHistory = globalThis as unknown as { memoryHistory?: ReturnType<typeof memoryHistoryStore> };

/** El almacén del historial: Supabase si hay llaves, si no la memoria del proceso. */
export function historyStore(): HistoryStore {
  const db = getDb();
  if (db) return supabaseHistoryStore(db);
  globalForHistory.memoryHistory ??= memoryHistoryStore();
  return globalForHistory.memoryHistory;
}
