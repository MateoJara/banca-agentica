// H-03 Reloj simulado de la demo. Todo el servidor (mock de Belo, vigía, orquestador) lee la hora de aquí,
// así el panel puede adelantar 4 h en un segundo. Solo importa lib/db/demo-state, para evitar ciclos.
import { registerDemoPart } from '@/lib/db/demo-state';

// Mañana del sábado de Francisco, después del pago del arriendo (mismo valor que usa el panel)
export const DEMO_START = '2026-11-28T09:00:00-05:00';
export const MAX_ADVANCE_HOURS = 48;

// Un solo reloj por proceso, compartido entre peticiones (igual que el BeloMock)
const globalForClock = globalThis as unknown as { demoClockMs?: number };

function ms(): number {
  globalForClock.demoClockMs ??= Date.parse(DEMO_START);
  return globalForClock.demoClockMs;
}

// Hora de Colombia (UTC-5, sin horario de verano) con offset explícito: "2026-11-28T13:00:00-05:00"
export function toBogotaIso(epochMs: number): string {
  return new Date(epochMs - 5 * 3600_000).toISOString().replace(/\.\d{3}Z$/, '-05:00');
}

// Hora actual de la demo. Úsala como `now` en el orquestador y el motor.
export function nowIso(): string {
  return toBogotaIso(ms());
}

// Adelanta el reloj. Las horas pueden tener decimales (0.5 = 30 min).
export function advance(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_ADVANCE_HOURS) {
    throw new Error(`Las horas deben estar entre 0 y ${MAX_ADVANCE_HOURS}`);
  }
  globalForClock.demoClockMs = ms() + Math.round(hours * 3600_000);
  return nowIso();
}

export function resetClock(): void {
  globalForClock.demoClockMs = Date.parse(DEMO_START);
}

// Estado compartido entre instancias (lib/db/demo-state)
registerDemoPart('clock', {
  dump: () => ms(),
  load: (data) => {
    globalForClock.demoClockMs = typeof data === 'number' ? data : Date.parse(DEMO_START);
  },
});
