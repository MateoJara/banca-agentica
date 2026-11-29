'use server';
// Acciones del servidor que usan los botones del panel de demo (H-50).
// Cada cambio corre dentro de withDemoState (D11, issue #12) para que se guarde en Supabase y lo vean
// el chat, WhatsApp y /aprobar aunque Vercel los atienda en otra instancia. El redirect va afuera:
// lanza una excepción y, si corriera adentro, el estado no se guardaría.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { FRANCISCO_ID } from '@/lib/belo';
import { formatMoney, getNotifier } from '@/lib/agent';
import { llmFromEnv } from '@/lib/agent/llm';
import { withDemoState } from '@/lib/db/demo-state';
import { analyzeInvoice, type InvoiceAnalysis } from '@/lib/invoices';
import { MAX_INVOICE_CHARS } from '@/lib/invoices/extract';
import { getOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { normalizeAmountInput } from './overview';
import {
  advanceClock,
  dollarRateSchema,
  MAX_ADVANCE_HOURS,
  resetDemo,
  setDollarRate,
  simulateInputSchema,
  simulateTransaction,
} from './demo';

// Solo se vuelve a páginas de la app, nunca a una dirección que llegue en el formulario
const RETURN_TO = ['/panel', '/historial', '/metas'] as const;

function back(error?: string, returnTo: string = '/panel'): never {
  const path = (RETURN_TO as readonly string[]).includes(returnTo) ? returnTo : '/panel';
  revalidatePath('/panel');
  revalidatePath('/historial');
  revalidatePath('/metas');
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : path);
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
    amount: normalizeAmountInput(String(formData.get('amount') ?? '')), // "45.000" pesos y "10.50" dólares
    currency: formData.get('currency') ?? 'COLt',
    description: formData.get('description') || undefined,
  });
  if (!parsed.success) back(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  // Lo que detecta el vigía pasa a propuestas y se le anuncia a Francisco (issue #9, P2)
  back(
    await run(
      async () => runPipeline(FRANCISCO_ID, await simulateTransaction(parsed.data)),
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
      async () => runPipeline(FRANCISCO_ID, await advanceClock(parsed.data)),
      'No se pudo adelantar el reloj',
    ),
  );
}

// "Nueva meta" (sobre de meta con objetivo y fecha estimada opcional). Los montos llegan como "3.000.000".
export async function createGoalAction(formData: FormData): Promise<void> {
  const returnTo = String(formData.get('returnTo') ?? '/metas');
  const deadline = String(formData.get('deadline') ?? '').trim();
  const input = {
    name: String(formData.get('name') ?? ''),
    target: String(formData.get('target') ?? '').replace(/[.\s$]/g, ''),
    ...(deadline ? { deadline } : {}),
  };
  let error: string | undefined;
  try {
    await withDemoState(async () => {
      const res = getOrchestrator().createGoal(FRANCISCO_ID, input);
      if (!res.ok) error = res.error;
    });
  } catch (e) {
    error = e instanceof Error ? e.message : 'No se pudo crear la meta';
  }
  back(error, returnTo);
}

// "Borrar meta" en /metas: solo las metas que creó Francisco (las de la demo quedan protegidas). No mueve plata.
export async function deleteGoalAction(formData: FormData): Promise<void> {
  const returnTo = String(formData.get('returnTo') ?? '/metas');
  const goalId = String(formData.get('goalId') ?? '');
  let error: string | undefined;
  try {
    await withDemoState(async () => {
      const res = getOrchestrator().removeGoal(FRANCISCO_ID, goalId);
      if (!res.ok) error = res.reason;
    });
  } catch (e) {
    error = e instanceof Error ? e.message : 'No se pudo borrar la meta';
  }
  back(error, returnTo);
}

// "Transferir al viaje": pasa lo del sobre de redondeo a una meta. Movimiento virtual (D12).
export async function moveToGoalAction(formData: FormData): Promise<void> {
  const returnTo = String(formData.get('returnTo') ?? '/metas');
  const fromId = String(formData.get('fromId') ?? '');
  const toId = String(formData.get('toId') ?? '');
  let error: string | undefined;
  try {
    await withDemoState(async () => {
      const res = await getOrchestrator().moveBetweenEnvelopes(FRANCISCO_ID, { fromId, toId });
      if (!res.ok) {
        error = res.error;
        return;
      }
      const names = Object.fromEntries(res.envelopes.map((e) => [e.id, e.name]));
      await getNotifier()
        .notify(FRANCISCO_ID, `Pasaste lo del sobre ${names[fromId]} a ${names[toId]}. Es un movimiento entre tus sobres: no se movió plata de tu cuenta.`)
        .catch(() => undefined);
    });
  } catch (e) {
    error = e instanceof Error ? e.message : 'No se pudo mover';
  }
  back(error, returnTo);
}

// "Rechazar" en una fila de la bitácora: rechaza esa propuesta y se lo cuenta a Francisco en el chat.
export async function rejectProposalAction(formData: FormData): Promise<void> {
  const proposalId = String(formData.get('proposalId') ?? '');
  const returnTo = String(formData.get('returnTo') ?? '/panel');
  let error: string | undefined;
  try {
    await withDemoState(async () => {
      const res = getOrchestrator().rejectProposal(FRANCISCO_ID, proposalId);
      if (!res.ok) {
        error = res.reason;
        return;
      }
      await getNotifier()
        .notify(FRANCISCO_ID, `Listo, rechazaste la propuesta de ${formatMoney(res.proposal.amount)}. No se movió nada.`)
        .catch(() => undefined);
    });
  } catch (e) {
    error = e instanceof Error ? e.message : 'No se pudo rechazar';
  }
  back(error, returnTo);
}

// Fase 1 del rediseño: el presentador sube o baja el dólar para mostrar las alertas de tasa
export async function dollarRateAction(formData: FormData): Promise<void> {
  const parsed = dollarRateSchema.safeParse(String(formData.get('rate') ?? ''));
  if (!parsed.success) back(parsed.error.issues[0]?.message ?? 'Tasa inválida');
  back(
    await run(
      async () => runPipeline(FRANCISCO_ID, await setDollarRate(parsed.data)),
      'No se pudo mover el dólar',
    ),
  );
}

export async function resetAction(): Promise<void> {
  back(await run(resetDemo, 'No se pudo reiniciar'));
}

// H-40 y H-41: lee una cuenta de cobro pegada y la compara con el historial de Francisco. No guarda nada
// ni mueve plata, así que no necesita withDemoState.
export type InvoiceFormState = { text: string; result?: InvoiceAnalysis };

export async function analyzeInvoiceAction(_prev: InvoiceFormState, formData: FormData): Promise<InvoiceFormState> {
  const text = String(formData.get('invoice') ?? '').slice(0, MAX_INVOICE_CHARS);
  return { text, result: await analyzeInvoice(text, { llm: llmFromEnv() }) };
}
