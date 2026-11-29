'use server';
// Recorrido guiado desde el chat: los mismos pasos del panel de demo (H-50), pero sin salir del chat y
// sin redirigir. Pensado para el jurado que abre el link: un botón por momento del guion y la respuesta
// del agente aparece en la conversación (el chat la recoge con su consulta de cada pocos segundos).
// Cada paso corre en withDemoState, así que usa el Francisco de este navegador (D16) y nunca toca otra.
// Si un paso va fuera de orden (por ejemplo subir el dólar sin haber respondido el pago), no hace nada
// y devuelve una pista: así la demo nunca parece rota.
import Decimal from 'decimal.js';
import { getBelo, FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { advanceClock, resetDemo, setDollarRate, simulateTransaction } from '@/app/panel/demo';
import { EMPIEZA_POR_EL_PAGO, RESPONDE_PRIMERO } from './demo-steps-text';

export type DemoStep = 'pago' | 'dolar-alto' | 'dia-siguiente' | 'reiniciar';
export type DemoStepResult = { ok: true } | { ok: false; error: string };

// Dólares libres: el saldo en USDT menos lo marcado en sobres en dólares (impuestos, ahorro)
async function freeUsdt(): Promise<Decimal> {
  const balances = await getBelo().getBalances(FRANCISCO_ID);
  const total = new Decimal(balances.find((b) => b.currency === 'USDT')?.available ?? '0');
  const marked = getOrchestrator()
    .envelopes(FRANCISCO_ID)
    .filter((e) => e.currency === 'USDT')
    .reduce((s, e) => s.plus(e.balance), new Decimal(0));
  return total.minus(marked);
}

// Cada paso devuelve un texto de error si no se puede hacer ahora, o nada si se hizo
const STEPS: Record<DemoStep, () => Promise<string | undefined>> = {
  // Le llega su pago de USD 1.800: el agente propone repartirlo
  pago: async () => {
    if (getOrchestrator().pendingProposal(FRANCISCO_ID)) return RESPONDE_PRIMERO;
    await runPipeline(
      FRANCISCO_ID,
      await simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' }),
    );
    return undefined;
  },
  // El dólar sube a $4.200 (6,3% sobre el promedio): llega la alerta de tasa
  'dolar-alto': async () => {
    if (getOrchestrator().pendingProposal(FRANCISCO_ID)) return RESPONDE_PRIMERO;
    if ((await freeUsdt()).lt(50)) return EMPIEZA_POR_EL_PAGO;
    await runPipeline(FRANCISCO_ID, await setDollarRate('4200'));
    return undefined;
  },
  // Pasa un día: recordatorios de pagos que vencen mañana
  'dia-siguiente': async () => {
    // Pasar un día vencería la propuesta que espera respuesta: mejor pedir que la respondan
    if (getOrchestrator().pendingProposal(FRANCISCO_ID)) return RESPONDE_PRIMERO;
    await runPipeline(FRANCISCO_ID, await advanceClock(24));
    return undefined;
  },
  // Todo vuelve a los datos de Francisco
  reiniciar: async () => {
    await resetDemo();
    return undefined;
  },
};

export async function runDemoStep(step: DemoStep): Promise<DemoStepResult> {
  const fn = STEPS[step];
  if (!fn) return { ok: false, error: 'Paso desconocido' };
  try {
    const error = await withDemoState(() => fn());
    return error ? { ok: false, error } : { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'No se pudo hacer ese paso' };
  }
}
