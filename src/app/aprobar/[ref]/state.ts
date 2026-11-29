// Dónde buscar la operación de /aprobar. Desde D16 cada navegador tiene su propio Francisco (cookie
// demo_session), pero los links que manda WhatsApp son del Francisco de siempre (fila "francisco"). Si Francisco
// abre ese link en el navegador del celular, su sesión nueva no tiene la operación y salía "Aprobación no
// encontrada". Por eso: primero el Francisco de este navegador y, si ahí no está, el de WhatsApp.
import { supabaseStorage, withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';

type Runner = <T>(fn: () => Promise<T>) => Promise<T>;

const NOT_HERE = Symbol('no está en esta sesión');

const defaults: { session: Runner; whatsapp: Runner; has: (ref: string) => boolean } = {
  session: (fn) => withDemoState(fn),
  // storage explícito = la fila "francisco" (la de WhatsApp); sin Supabase, la memoria del proceso
  whatsapp: (fn) => withDemoState(fn, supabaseStorage()),
  has: (ref) => getOrchestrator().findByRef(ref) !== undefined,
};

/** Corre `fn` con el estado de la demo que tiene la operación `ref` (este navegador o WhatsApp). */
export async function withApprovalState<T>(ref: string, fn: () => Promise<T>, deps = defaults): Promise<T> {
  const here = await deps.session<T | typeof NOT_HERE>(async () => (deps.has(ref) ? fn() : NOT_HERE));
  if (here !== NOT_HERE) return here as T;
  return deps.whatsapp(fn);
}
