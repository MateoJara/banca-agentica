// Estado compartido de la demo. En Vercel cada ruta puede correr en una instancia distinta, así que el
// estado en memoria (mock de Belo, reloj, vigía, propuestas) se carga de Supabase al empezar cada
// petición y se guarda al terminar. Sin llaves de Supabase no hace nada: todo sigue en memoria.
//
// Uso en una ruta o server action:
//   return withDemoState(async () => { ...lo de siempre... });
// Lo que corre dentro de after() necesita su propio withDemoState.
import { AsyncLocalStorage } from 'node:async_hooks';
import { getDb } from './client';

const USER_ID = 'laura'; // un solo usuario en la demo

// Cada módulo con estado se registra con un nombre, cómo volcarlo a JSON y cómo cargarlo.
// load(undefined) = arranque en frío: vuelve al estado inicial de Laura.
export type DemoStatePart = { dump(): unknown; load(data: unknown): void };
const parts = new Map<string, DemoStatePart>();

export function registerDemoPart(name: string, part: DemoStatePart): void {
  parts.set(name, part);
}

export type StoredState = { data: Record<string, unknown>; version: number };

// Dónde vive el estado. Supabase en la app; en memoria en las pruebas.
export interface DemoStateStorage {
  load(userId: string): Promise<StoredState | null>;
  // Guarda si la versión sigue siendo `expected`; si otra petición ganó, lanza error
  save(userId: string, data: Record<string, unknown>, expected: number | null): Promise<void>;
}

export class VersionConflictError extends Error {
  constructor() {
    super('Otra petición cambió el estado de la demo al mismo tiempo; vuelve a intentar');
  }
}

export function supabaseStorage(): DemoStateStorage | null {
  const db = getDb();
  if (!db) return null;
  return {
    async load(userId) {
      const { data, error } = await db.from('demo_state').select('data, version').eq('user_id', userId).maybeSingle();
      if (error) throw new Error(`No se pudo leer el estado de la demo: ${error.message}`);
      return data ? { data: data.data as Record<string, unknown>, version: data.version as number } : null;
    },
    async save(userId, data, expected) {
      if (expected === null) {
        const { error } = await db.from('demo_state').insert({ user_id: userId, data, version: 1 });
        if (error?.code === '23505') throw new VersionConflictError(); // otra petición la creó primero
        if (error) throw new Error(`No se pudo guardar el estado de la demo: ${error.message}`);
        return;
      }
      const { data: rows, error } = await db
        .from('demo_state')
        .update({ data, version: expected + 1, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('version', expected)
        .select('version');
      if (error) throw new Error(`No se pudo guardar el estado de la demo: ${error.message}`);
      if (!rows || rows.length === 0) throw new VersionConflictError();
    },
  };
}

// Candado dentro del proceso: dos peticiones en la misma instancia no se mezclan en memoria
let queue: Promise<unknown> = Promise.resolve();
// Marca si ya estamos dentro de un withDemoState, para que uno anidado no espere al de afuera
const insideDemoState = new AsyncLocalStorage<boolean>();

function dumpAll(base: Record<string, unknown>): Record<string, unknown> {
  // Conserva las partes que esta ruta no cargó (por ejemplo, si no importó el orquestador)
  const out = { ...base };
  for (const [name, part] of parts) out[name] = part.dump();
  return out;
}

export async function withDemoState<T>(
  fn: () => Promise<T>,
  storage: DemoStateStorage | null = supabaseStorage(),
): Promise<T> {
  // Sin llaves, o ya dentro de otro withDemoState (el estado ya está cargado): solo corre
  if (!storage || insideDemoState.getStore()) return fn();

  const run = () => insideDemoState.run(true, async () => {
    const stored = await storage.load(USER_ID);
    const base = stored?.data ?? {};
    for (const [name, part] of parts) part.load(base[name]);
    const before = JSON.stringify(dumpAll(base));

    const result = await fn();

    const after = dumpAll(base);
    if (JSON.stringify(after) !== before) await storage.save(USER_ID, after, stored?.version ?? null);
    return result;
  });

  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

// Para `npm run seed` y pruebas: guardar en memoria sin red
export function memoryStorage(): DemoStateStorage & { rows: Map<string, StoredState> } {
  const rows = new Map<string, StoredState>();
  return {
    rows,
    async load(userId) {
      const r = rows.get(userId);
      return r ? structuredClone(r) : null;
    },
    async save(userId, data, expected) {
      const current = rows.get(userId);
      if ((current?.version ?? null) !== expected) throw new VersionConflictError();
      rows.set(userId, { data: structuredClone(data), version: (expected ?? 0) + 1 });
    },
  };
}
