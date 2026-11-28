// Punto de entrada: chat, WhatsApp, panel y /aprobar usan la misma instancia (issue #7).
// Una sola por proceso, igual que getBeloMock(), para que todos vean las mismas propuestas.
import { getBelo, getBeloMock } from '@/lib/belo';
import { lauraSeed } from '@/lib/db/seed-data';
import type { Envelope } from '@/lib/engine/goals';
import { Orchestrator, type ApproveResult, type MockApprover } from './orchestrator';
import { MemoryStore } from './store';

export { Orchestrator } from './orchestrator';
export type { AnswerResult, ApprovalResult, ApproveResult, MockApprover } from './orchestrator';

// Aprobación del mock. Usa BeloMock.approve cuando exista (issue #6); mientras tanto responde
// not_found, así nada se da por aprobado sin que el mock lo confirme.
const mockApprover: MockApprover = {
  async approve(ref: string, code: string): Promise<ApproveResult> {
    const mock = getBeloMock() as unknown as Partial<MockApprover>;
    if (typeof mock.approve !== 'function') return { ok: false, reason: 'not_found' };
    return mock.approve.call(getBeloMock(), ref, code);
  },
};

type Shared = { orchestrator?: Orchestrator; store?: MemoryStore };
const globalForOrchestrator = globalThis as unknown as { orchestratorShared?: Shared };

function shared(): Shared {
  globalForOrchestrator.orchestratorShared ??= {};
  return globalForOrchestrator.orchestratorShared;
}

// [por confirmar] Reloj: por ahora la hora real. Cuando exista el reloj simulado del vigía (H-03,
// P1) se pasa aquí para que los vencimientos sigan el reloj de la demo.
const realClock = (): string => new Date().toISOString();

// Reglas y sobres del seed de Laura (lib/db, P1). Cuando el estado viva en Supabase se leen de ahí.
function lauraRules(userId: string) {
  const seed = lauraSeed();
  return seed.user.id === userId ? seed.rules.map((r, i) => ({ ...r, id: `seed-rule-${i}` })) : [];
}

function lauraEnvelopes(userId: string): Envelope[] {
  const seed = lauraSeed();
  if (seed.user.id !== userId) return [];
  return seed.envelopes.map((e) => ({ ...e, id: `env-${e.name.toLowerCase()}` }));
}

export function getOrchestrator(): Orchestrator {
  const s = shared();
  s.store ??= new MemoryStore();
  s.orchestrator ??= new Orchestrator({
    belo: getBelo(),
    approver: mockApprover,
    store: s.store,
    now: realClock,
    getCapRules: lauraRules,
    initialEnvelopes: lauraEnvelopes,
  });
  return s.orchestrator;
}

// Borra propuestas y operaciones (lo usa el reinicio del panel de demo)
export function resetOrchestrator(): void {
  shared().store?.reset();
}
