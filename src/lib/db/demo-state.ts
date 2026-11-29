// Estado compartido de la demo. En Vercel cada ruta puede correr en una instancia distinta, así que el
// estado en memoria (mock de Belo, reloj, vigía, propuestas) se carga de Supabase al empezar cada
// petición y se guarda al terminar. Sin llaves de Supabase no hace nada: todo sigue en memoria.
//
// Uso en una ruta o server action:
//   return withDemoState(async () => { ...lo de siempre... });
// Lo que corre dentro de after() necesita su propio withDemoState.
//
// Un Francisco por sesión (D16): si la petición trae la cookie `demo_session` (la pone src/middleware.ts),
// el estado va en su propia fila ("s:<uuid>") y dos navegadores no se pisan. Sin cookie (WhatsApp, el
// MCP público, scripts y pruebas) se usa la fila de siempre, "francisco". En Vercel se activa con
// DEMO_PER_SESSION=1, después de correr la migración 003; en local sin Supabase, siempre.
import { AsyncLocalStorage } from 'node:async_hooks';
import { getDb } from './client';
import { DEFAULT_DEMO_KEY, DEMO_SESSION_COOKIE, demoKeyFor, isDemoSessionId } from './demo-session';

// Cada módulo con estado se registra con un nombre, cómo volcarlo a JSON y cómo cargarlo.
// load(undefined) = arranque en frío: vuelve al estado inicial de Francisco.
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
// Marca si ya estamos dentro de un withDemoState (y con qué fila), para que uno anidado no espere al de afuera
const insideDemoState = new AsyncLocalStorage<{ key: string }>();

/** Fila de demo_state de la petición actual ('francisco' o 's:<uuid>'); 'francisco' fuera de withDemoState. */
export function currentDemoKey(): string {
  return insideDemoState.getStore()?.key ?? DEFAULT_DEMO_KEY;
}

// Lo que corre después de guardar el estado en Supabase (D26: el historial de pagos en sus tablas).
// Un error aquí se registra y no tumba la petición: demo_state ya quedó guardado.
type AfterSave = (key: string) => Promise<void>;
const afterSave: AfterSave[] = [];
export function registerAfterSave(fn: AfterSave): void {
  if (!afterSave.includes(fn)) afterSave.push(fn);
}

function dumpAll(base: Record<string, unknown>): Record<string, unknown> {
  // Conserva las partes que esta ruta no cargó (por ejemplo, si no importó el orquestador)
  const out = { ...base };
  for (const [name, part] of parts) out[name] = part.dump();
  return out;
}

/** Sesión de la petición actual; null fuera de una petición (pruebas, scripts) o sin cookie válida. */
async function requestSessionId(): Promise<string | null> {
  try {
    const { cookies } = await import('next/headers');
    const value = (await cookies()).get(DEMO_SESSION_COOKIE)?.value;
    return isDemoSessionId(value) ? value : null;
  } catch {
    return null;
  }
}

function perSessionEnabled(hasSupabase: boolean): boolean {
  return !hasSupabase || process.env.DEMO_PER_SESSION === '1';
}

// En local sin Supabase, cada sesión se guarda en la memoria del proceso
const globalForLocal = globalThis as unknown as { localDemoStorage?: ReturnType<typeof memoryStorage> };
function localSessionStorage(): DemoStateStorage {
  globalForLocal.localDemoStorage ??= memoryStorage();
  return globalForLocal.localDemoStorage;
}

/** Fila y almacén para esta petición. `storage` explícito (pruebas, seed) usa siempre la fila "francisco". */
async function resolveTarget(
  storage: DemoStateStorage | null | undefined,
): Promise<{ key: string; storage: DemoStateStorage | null }> {
  if (storage !== undefined) return { key: DEFAULT_DEMO_KEY, storage };
  const remote = supabaseStorage();
  const session = await requestSessionId();
  if (session && perSessionEnabled(remote !== null)) {
    return { key: demoKeyFor(session), storage: remote ?? localSessionStorage() };
  }
  return { key: DEFAULT_DEMO_KEY, storage: remote };
}

export async function withDemoState<T>(fn: () => Promise<T>, storageArg?: DemoStateStorage | null): Promise<T> {
  // Ya dentro de otro withDemoState (el estado ya está cargado): solo corre
  if (insideDemoState.getStore()) return fn();
  const { key, storage } = await resolveTarget(storageArg);
  // Sin llaves y sin sesión: todo sigue en memoria (con la fila de siempre)
  if (!storage) return insideDemoState.run({ key }, fn);
  const remote = storageArg === undefined && getDb() !== null;

  const run = () => insideDemoState.run({ key }, async () => {
    const stored = await storage.load(key);
    const base = stored?.data ?? {};
    for (const [name, part] of parts) part.load(base[name]);
    const before = JSON.stringify(dumpAll(base));

    const result = await fn();

    const after = dumpAll(base);
    if (JSON.stringify(after) !== before) {
      await storage.save(key, after, stored?.version ?? null);
      if (remote) {
        // El sincronizador del historial (lib/dashboard/sync) se registra al cargarse; se importa aquí, sin
        // importarlo arriba, para que cualquier ruta que guarde (panel, chat, aprobar…) lo active sin un ciclo
        await import('@/lib/dashboard/sync').catch((err) => console.error('[demo-state] historial:', err));
        for (const fn of afterSave) {
          await fn(key).catch((err) => console.error('[demo-state] después de guardar:', err instanceof Error ? err.message : err));
        }
      }
    }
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
