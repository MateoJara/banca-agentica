'use server';
// Acciones del servidor que usan los botones del panel de demo (H-50).
// Cada cambio corre dentro de withDemoState (D11, issue #12) para que se guarde en Supabase y lo vean
// el chat, WhatsApp y /aprobar aunque Vercel los atienda en otra instancia. El redirect va afuera:
// lanza una excepción y, si corriera adentro, el estado no se guardaría.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { LAURA_ID } from '@/lib/belo';
import { llmFromEnv } from '@/lib/agent/llm';
import { withDemoState } from '@/lib/db/demo-state';
import { analyzeInvoice, type InvoiceAnalysis } from '@/lib/invoices';
import { MAX_INVOICE_CHARS } from '@/lib/invoices/extract';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import {
  advanceClock,
  dollarRateSchema,
  MAX_ADVANCE_HOURS,
  resetDemo,
  setDollarRate,
  simulateInputSchema,
  simulateTransaction,
} from './demo';

function back(error?: string): never {
  revalidatePath('/panel');
  redirect(error ? `/panel?error=${encodeURIComponent(error)}` : '/panel');
}

async function run(fn: () => Promise<unknown>, fallback: string): Promise<string | undefined> {
  try {
    await withDemoState(async () => {
      await fn();
    });
    return undefined;
  } catch (e) {
    return e instanceof Error ? e.message : fallback;
  }
}

export async function simulateAction(formData: FormData): Promise<void> {
  const parsed = simulateInputSchema.safeParse({
    kind: formData.get('kind'),
    amount: String(formData.get('amount') ?? '').replace(/\./g, ''), // admite "45.000"
    currency: formData.get('currency') ?? 'COLt',
    description: formData.get('description') || undefined,
  });
  if (!parsed.success) back(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  // Lo que detecta el vigía pasa a propuestas y se le anuncia a Laura (issue #9, P2)
  back(
    await run(
      async () => runPipeline(LAURA_ID, await simulateTransaction(parsed.data)),
      'No se pudo simular',
    ),
  );
}

const hoursSchema = z.coerce.number().positive().max(MAX_ADVANCE_HOURS);

export async function advanceAction(formData: FormData): Promise<void> {
  const parsed = hoursSchema.safeParse(formData.get('hours'));
  if (!parsed.success) back(`Las horas deben estar entre 0 y ${MAX_ADVANCE_HOURS}`);
  // Al adelantar el reloj: propuestas nuevas, avisos de los 10 min y vencimientos (issues #9 y #8, P2)
  back(
    await run(
      async () => runPipeline(LAURA_ID, await advanceClock(parsed.data)),
      'No se pudo adelantar el reloj',
    ),
  );
}

// Fase 1 del rediseño: el presentador sube o baja el dólar para mostrar las alertas de tasa
export async function dollarRateAction(formData: FormData): Promise<void> {
  const parsed = dollarRateSchema.safeParse(String(formData.get('rate') ?? ''));
  if (!parsed.success) back(parsed.error.issues[0]?.message ?? 'Tasa inválida');
  back(
    await run(
      async () => runPipeline(LAURA_ID, await setDollarRate(parsed.data)),
      'No se pudo mover el dólar',
    ),
  );
}

export async function resetAction(): Promise<void> {
  back(await run(resetDemo, 'No se pudo reiniciar'));
}

// H-40 y H-41: lee una cuenta de cobro pegada y la compara con el historial de Laura. No guarda nada
// ni mueve plata, así que no necesita withDemoState.
export type InvoiceFormState = { text: string; result?: InvoiceAnalysis };

export async function analyzeInvoiceAction(_prev: InvoiceFormState, formData: FormData): Promise<InvoiceFormState> {
  const text = String(formData.get('invoice') ?? '').slice(0, MAX_INVOICE_CHARS);
  return { text, result: await analyzeInvoice(text, { llm: llmFromEnv() }) };
}
