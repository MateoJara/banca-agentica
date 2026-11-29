// Controles del panel de demo (H-50). Usa el vigía y el reloj reales de P1 (lib/watcher, H-03):
// un movimiento simulado mueve el saldo del BeloMock y adelantar el reloj corre el vigía.
// Lo único que agrega el panel es que Reiniciar también borre las propuestas del orquestador y los
// avisos que el agente le mandó a Francisco en el chat.
import { resetNotifier } from '@/lib/agent';
import { resetCategories } from '@/lib/dashboard/category-store';
import { resetOrchestrator } from '@/lib/orchestrator';
import { resetDemo as resetWatcherDemo } from '@/lib/watcher';

export {
  advanceClock,
  DEMO_START,
  getClock,
  getDemoSnapshot,
  MAX_ADVANCE_HOURS,
  simulateInputSchema,
  dollarRateSchema,
  setDollarRate,
  simulateTransaction,
  type DemoSnapshot,
  type SimulateInput,
} from '@/lib/watcher';

// Saldos, movimientos, reloj, memoria del vigía, propuestas, operaciones y avisos vuelven al inicio
export async function resetDemo(): Promise<void> {
  await resetWatcherDemo();
  resetOrchestrator();
  resetNotifier(); // conversación y avisos del chat (issue #16, P3)
  resetCategories(); // categorías del resumen (D24)
}
