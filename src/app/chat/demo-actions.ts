'use server';
// Recorrido guiado desde el chat: los mismos pasos del panel de demo (H-50), pero sin salir del chat y
// sin redirigir. Pensado para el jurado que abre el link: un botón por momento del guion y la respuesta
// del agente aparece en la conversación (el chat la recoge con su consulta de cada pocos segundos).
// Cada paso corre en withDemoState, así que usa la Laura de este navegador (D16) y nunca toca otra.
import { LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { advanceClock, resetDemo, setDollarRate, simulateTransaction } from '@/app/panel/demo';

export type DemoStep = 'pago' | 'dolar-alto' | 'dia-siguiente' | 'reiniciar';
export type DemoStepResult = { ok: true } | { ok: false; error: string };

const STEPS: Record<DemoStep, () => Promise<unknown>> = {
  // Le llega su pago de USD 1.800: el agente propone repartirlo
  pago: async () =>
    runPipeline(LAURA_ID, await simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' })),
  // El dólar sube a $4.200 (6,3% sobre el promedio): llega la alerta de tasa
  'dolar-alto': async () => runPipeline(LAURA_ID, await setDollarRate('4200')),
  // Pasa un día: recordatorios de pagos que vencen mañana
  'dia-siguiente': async () => runPipeline(LAURA_ID, await advanceClock(24)),
  // Todo vuelve a los datos de Laura
  reiniciar: () => resetDemo(),
};

export async function runDemoStep(step: DemoStep): Promise<DemoStepResult> {
  const fn = STEPS[step];
  if (!fn) return { ok: false, error: 'Paso desconocido' };
  try {
    await withDemoState(async () => {
      await fn();
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'No se pudo hacer ese paso' };
  }
}
