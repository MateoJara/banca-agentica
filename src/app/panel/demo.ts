// Controles del panel de demo (H-50). Usa el vigía y el reloj reales de P1 (lib/watcher, H-03):
// un movimiento simulado mueve el saldo del BeloMock y adelantar el reloj corre el vigía.
// Lo único que agrega el panel es que Reiniciar también borre las propuestas del orquestador y los
// avisos que el agente le mandó a Laura en el chat.
import { resetNotifier } from '@/lib/agent';
import { resetOrchestrator } from '@/lib/orchestrator';
import { resetRules } from '@/lib/rules/store';
import { resetDemo as resetWatcherDemo } from '@/lib/watcher';

export {
  advanceClock,
  DEMO_START,
  getClock,
  getDemoSnapshot,
  MAX_ADVANCE_HOURS,
  simulateInputSchema,
  simulateTransaction,
  type DemoSnapshot,
  type SimulateInput,
} from '@/lib/watcher';

// Saldos, movimientos, reloj, memoria del vigía, propuestas, operaciones y avisos vuelven al inicio
export async function resetDemo(): Promise<void> {
  await resetWatcherDemo();
  resetOrchestrator();
  resetRules(); // las reglas que editó Laura vuelven a las del seed
  resetNotifier(); // conversación y avisos del chat (issue #16, P3)
}
