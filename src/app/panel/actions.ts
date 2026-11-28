'use server';
// Acciones del servidor que usan los botones del panel de demo (H-50)
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { LAURA_ID } from '@/lib/belo';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { advanceClock, MAX_ADVANCE_HOURS, resetDemo, simulateInputSchema, simulateTransaction } from './demo';

function back(error?: string): never {
  revalidatePath('/panel');
  redirect(error ? `/panel?error=${encodeURIComponent(error)}` : '/panel');
}

export async function simulateAction(formData: FormData): Promise<void> {
  const parsed = simulateInputSchema.safeParse({
    kind: formData.get('kind'),
    amount: String(formData.get('amount') ?? '').replace(/\./g, ''), // admite "45.000"
    currency: formData.get('currency') ?? 'COLt',
    description: formData.get('description') || undefined,
  });
  if (!parsed.success) back(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  try {
    // Lo que detecta el vigía pasa a propuestas y se le anuncia a Laura (issue #9, P2)
    await runPipeline(LAURA_ID, await simulateTransaction(parsed.data));
  } catch (e) {
    back(e instanceof Error ? e.message : 'No se pudo simular');
  }
  back();
}

const hoursSchema = z.coerce.number().positive().max(MAX_ADVANCE_HOURS);

export async function advanceAction(formData: FormData): Promise<void> {
  const parsed = hoursSchema.safeParse(formData.get('hours'));
  if (!parsed.success) back(`Las horas deben estar entre 0 y ${MAX_ADVANCE_HOURS}`);
  // Al adelantar el reloj: propuestas nuevas, avisos de los 10 min y vencimientos (issues #9 y #8, P2)
  await runPipeline(LAURA_ID, await advanceClock(parsed.data));
  back();
}

export async function resetAction(): Promise<void> {
  await resetDemo();
  back();
}
