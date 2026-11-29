// Datos iniciales de Francisco (ficticios). Los valores por defecto salen de la sección 5 del documento maestro.
import type { Rule } from '@/contratos';
import { FRANCISCO_ID, franciscoInitialState, type MockBeloState } from '@/lib/belo/francisco';

export type SeedUser = { id: string; name: string; phone: string | null; prefs: Record<string, string> };
export type SeedEnvelope = {
  name: string;
  kind: 'goal' | 'round_up' | 'general';
  target: string | null;
  balance: string;
  currency: 'COLt' | 'USDT';
};

// Pagos fijos que el agente le recuerda (fase 4 del rediseño). Montos como string decimal.
export type SeedBill = {
  id: string;
  name: string;
  belotag: string;
  amount: string;
  currency: 'COLt' | 'USDT';
  dueDay: number; // día del mes en que vence
};

export type FranciscoSeed = {
  user: SeedUser;
  rules: Omit<Rule, 'id'>[];
  envelopes: SeedEnvelope[];
  bills: SeedBill[];
  mockBelo: MockBeloState;
  simNow: string; // hora simulada al arrancar la demo
};

export function franciscoSeed(): FranciscoSeed {
  return {
    user: {
      id: FRANCISCO_ID,
      name: 'Francisco',
      // El número real vinculado va en FRANCISCO_PHONE (.env), nunca en el repo
      phone: null,
      prefs: { timezone: 'America/Bogota' },
    },
    rules: [
      // D31: saldo ocioso y redondeo prendidos otra vez. Para que no molesten (por eso D15 los había apagado),
      // el pipeline solo los propone si no hay otra propuesta esperando ni un pago fijo por recordar.
      { userId: FRANCISCO_ID, type: 'idle_balance', params: { cushion: '300000', idleHours: '4', percent: '50' }, active: true },
      { userId: FRANCISCO_ID, type: 'round_up', params: { multiple: '10000', batchAt: '20:00' }, active: true },
      {
        userId: FRANCISCO_ID,
        type: 'income_split',
        params: {
          taxPercent: '15',
          savePercent: '20',
          taxEnvelopeId: 'env-impuestos',
          saveEnvelopeId: 'env-ahorro',
          monthlyPesos: '3000000',
        },
        active: true,
      },
      // Avisa cuando el dólar está 3% o más sobre el promedio del mes y propone cambiar la mitad de lo libre
      { userId: FRANCISCO_ID, type: 'fx_alert', params: { minAboveAvgPercent: '3', convertPercent: '50', minFreeUsdt: '50' }, active: true },
      // Un día antes de que venza un pago fijo, lo recuerda y propone pagarlo
      { userId: FRANCISCO_ID, type: 'bill_reminder', params: { daysBefore: '1' }, active: true },
      // Francisco gana unos USD 1.800 al mes (~7,2 millones): topes a su medida
      { userId: FRANCISCO_ID, type: 'daily_cap', params: { amount: '8000000' }, active: true },
      { userId: FRANCISCO_ID, type: 'monthly_cap', params: { amount: '15000000' }, active: true },
    ],
    envelopes: [
      // El id de cada sobre es "env-" + nombre en minúsculas (lib/orchestrator)
      { name: 'Impuestos', kind: 'general', target: null, balance: '0.00', currency: 'USDT' },
      { name: 'Ahorro', kind: 'goal', target: '5000.00', balance: '100.00', currency: 'USDT' },
      { name: 'Viaje', kind: 'goal', target: '3000000.00', balance: '930000.00', currency: 'COLt' },
      { name: 'Redondeo', kind: 'round_up', target: null, balance: '0.00', currency: 'COLt' },
    ],
    bills: [
      { id: 'bill-arriendo', name: 'Arriendo (parte de Francisco)', belotag: '@daniel-apto', amount: '1100000.00', currency: 'COLt', dueDay: 1 },
      { id: 'bill-internet', name: 'Internet', belotag: '@conexion-hogar', amount: '89900.00', currency: 'COLt', dueDay: 30 },
    ],
    mockBelo: franciscoInitialState(),
    simNow: '2026-11-28T09:00:00-05:00',
  };
}
