// Datos iniciales de Laura (ficticios). Los valores por defecto salen de la sección 5 del documento maestro.
import type { Rule } from '@/contratos';
import { LAURA_ID, lauraInitialState, type MockBeloState } from '@/lib/belo/laura';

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

export type LauraSeed = {
  user: SeedUser;
  rules: Omit<Rule, 'id'>[];
  envelopes: SeedEnvelope[];
  bills: SeedBill[];
  mockBelo: MockBeloState;
  simNow: string; // hora simulada al arrancar la demo
};

export function lauraSeed(): LauraSeed {
  return {
    user: {
      id: LAURA_ID,
      name: 'Laura',
      // El número real vinculado va en LAURA_PHONE (.env), nunca en el repo
      phone: null,
      prefs: { timezone: 'America/Bogota' },
    },
    rules: [
      { userId: LAURA_ID, type: 'idle_balance', params: { cushion: '300000', idleHours: '4', percent: '50' }, active: true },
      { userId: LAURA_ID, type: 'round_up', params: { multiple: '10000', batchAt: '20:00' }, active: true },
      { userId: LAURA_ID, type: 'daily_cap', params: { amount: '1000000' }, active: true },
      { userId: LAURA_ID, type: 'monthly_cap', params: { amount: '5000000' }, active: true },
    ],
    envelopes: [
      { name: 'Viaje', kind: 'goal', target: '3000000.00', balance: '930000.00', currency: 'COLt' },
      { name: 'Redondeo', kind: 'round_up', target: null, balance: '0.00', currency: 'COLt' },
    ],
    bills: [
      { id: 'bill-arriendo', name: 'Arriendo (parte de Laura)', belotag: '@daniel-apto', amount: '1100000.00', currency: 'COLt', dueDay: 1 },
      { id: 'bill-internet', name: 'Internet', belotag: '@conexion-hogar', amount: '89900.00', currency: 'COLt', dueDay: 30 },
    ],
    mockBelo: lauraInitialState(),
    simNow: '2026-11-28T09:00:00-05:00',
  };
}
