'use server';
// H-20 Aprobación con el código de Belo (versión simulada). El código solo se escribe aquí, nunca en el chat.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { explainResult, getNotifier } from '@/lib/agent';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';

const refSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const codeSchema = z.string().trim().regex(/^\d{6}$/, 'El código tiene 6 dígitos');

const REASONS: Record<string, string> = {
  bad_code: 'El código no coincide. Revisa el correo y vuelve a intentar.',
  expired: 'Esta aprobación venció. No se movió nada.',
  already_done: 'Esta operación ya no está esperando aprobación.',
  not_found: 'No encontramos esta operación.',
  failed: 'Belo no pudo completar la operación. Tu plata sigue igual.',
};

export async function approveAction(ref: string, formData: FormData): Promise<void> {
  const safeRef = refSchema.safeParse(ref);
  if (!safeRef.success) redirect('/aprobar/no-existe');
  const path = `/aprobar/${safeRef.data}`;
  const code = codeSchema.safeParse(formData.get('code') ?? '');
  if (!code.success) redirect(`${path}?error=${encodeURIComponent(code.error.issues[0].message)}`);

  const result = await withDemoState(async () => {
    const res = await getOrchestrator().approveOperation(safeRef.data, code.data);
    if (res.ok) {
      // Cierra la conversación con el resultado y el saldo final (P3)
      await getNotifier()
        .notify(res.proposal.userId, explainResult(res.operation, res.proposal))
        .catch(() => undefined);
    }
    return res;
  });

  revalidatePath(path);
  if (!result.ok) redirect(`${path}?error=${encodeURIComponent(REASONS[result.reason] ?? 'No se pudo aprobar')}`);
  redirect(`${path}?ok=1`);
}
