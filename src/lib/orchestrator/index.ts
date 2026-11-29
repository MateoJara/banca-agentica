// Punto de entrada: chat, WhatsApp, panel y /aprobar usan la misma instancia (issue #7).
// Una sola por proceso, igual que getBeloMock(), para que todos vean las mismas propuestas.
import { getBelo, getBeloMock } from '@/lib/belo';
import { registerDemoPart } from '@/lib/db/demo-state';
import { franciscoSeed } from '@/lib/db/seed-data';
import type { Envelope } from '@/lib/engine/goals';
import { getRules, resetRules } from '@/lib/rules/store';
import { nowIso } from '@/lib/watcher/clock';
import { Orchestrator, type ApproveResult, type MockApprover } from './orchestrator';
import { MemoryStore, type StoreDump } from './store';

export { Orchestrator } from './orchestrator';
export type {
  AnswerResult,
  ApprovalResult,
  ApproveResult,
  CancelResult,
  GoalResult,
  MockApprover,
  MoveResult,
  ResendResult,
  TransferCommand,
  TransferResult,
} from './orchestrator';

// Aprobación del mock con el código del "correo" (BeloMock.approve, issue #6). En Belo real esto
// pasa dentro de Belo y el orquestador solo consulta el estado con getTransaction.
const mockApprover: MockApprover = {
  approve: (ref: string, code: string): Promise<ApproveResult> => getBeloMock().approve(ref, code),
  resend: (ref: string) => getBeloMock().resendApprovalCode(ref),
  cancel: (ref: string) => getBeloMock().cancel(ref),
};

type Shared = { orchestrator?: Orchestrator; store?: MemoryStore };
const globalForOrchestrator = globalThis as unknown as { orchestratorShared?: Shared };

function shared(): Shared {
  globalForOrchestrator.orchestratorShared ??= {};
  return globalForOrchestrator.orchestratorShared;
}

// Issue #10: en Vercel cada ruta puede correr en otra instancia. withDemoState (lib/db, P1) carga
// este store de Supabase al empezar cada petición y lo guarda al terminar.
// Importar este módulo siempre de forma estática: si se registra a mitad de una petición, el
// load inicial no lo alcanza y el dump final guardaría un store vacío.
registerDemoPart('orchestrator', {
  dump: () => shared().store?.dump(),
  load: (data) => {
    shared().store ??= new MemoryStore();
    shared().store!.load(data as StoreDump | undefined);
  },
});

// Reglas y sobres del seed de Francisco (lib/db, P1). Cuando el estado viva en Supabase se leen de ahí.
// H-71: las reglas del seed con lo que Francisco cambió en /reglas (por sesión). Sin cambios, son el seed.
export function franciscoRules(userId: string) {
  return getRules(userId);
}

// Pagos fijos de Francisco (seed, D15) para los recordatorios
export function franciscoBills(userId: string) {
  const seed = franciscoSeed();
  return seed.user.id === userId ? seed.bills : [];
}

function franciscoEnvelopes(userId: string): Envelope[] {
  const seed = franciscoSeed();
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
    now: nowIso, // reloj simulado del vigía (H-03): los vencimientos siguen la hora de la demo
    getCapRules: franciscoRules,
    initialEnvelopes: franciscoEnvelopes,
    // A quien se le pagó queda en los contactos del Belo simulado (en Belo real, Belo guarda los recientes)
    rememberContact: (userId, c) => void getBeloMock().addContact(userId, c),
  });
  return s.orchestrator;
}

// Borra propuestas, operaciones, sobres y avisos (lo usa el reinicio del panel de demo).
// Con estado compartido, el reinicio solo se guarda si corre dentro de withDemoState.
export function resetOrchestrator(): void {
  shared().store?.reset();
  resetRules(); // H-71: Reiniciar también vuelve las reglas al seed
}
