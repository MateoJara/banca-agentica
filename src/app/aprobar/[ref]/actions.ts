'use server';
// H-20 Aprobación con el código de Belo (versión simulada). El código solo se escribe aquí, nunca en el chat.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { explainResult, formatMoney, getNotifier, mailOperationCode } from '@/lib/agent';
import { withApprovalState } from './state';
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

  const result = await withApprovalState(safeRef.data, async () => {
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

// "Reenviar código": Belo manda uno nuevo (el anterior deja de servir). Máximo 3 veces por operación.
export async function resendCodeAction(ref: string): Promise<void> {
  const safeRef = refSchema.safeParse(ref);
  if (!safeRef.success) redirect('/aprobar/no-existe');
  const path = `/aprobar/${safeRef.data}`;
  const res = await withApprovalState(safeRef.data, async () => {
    const r = getOrchestrator().resendCode(safeRef.data);
    // Francisco de WhatsApp: el código nuevo también le llega al correo (si falla, /aprobar lo muestra)
    const found = r.ok ? getOrchestrator().findByRef(safeRef.data) : undefined;
    if (r.ok && found) await mailOperationCode(safeRef.data, found.proposal, { resent: true, code: r.code });
    return r;
  });
  revalidatePath(path);
  if (res.ok) redirect(`${path}?resent=${res.left}`);
  const text =
    res.reason === 'limit'
      ? 'Ya reenviamos el código 3 veces. Usa el último que te llegó o cancela y vuelve a empezar.'
      : 'Esta operación ya no espera un código.';
  redirect(`${path}?error=${encodeURIComponent(text)}`);
}

// "Cancelar operación": Francisco se arrepiente antes de poner el código. No se mueve plata y el chat lo cuenta.
export async function cancelAction(ref: string): Promise<void> {
  const safeRef = refSchema.safeParse(ref);
  if (!safeRef.success) redirect('/aprobar/no-existe');
  const path = `/aprobar/${safeRef.data}`;
  const res = await withApprovalState(safeRef.data, async () => {
    const r = getOrchestrator().cancelOperation(safeRef.data);
    if (r.ok) {
      await getNotifier()
        .notify(
          r.proposal.userId,
          `Cancelaste la operación de ${formatMoney(r.proposal.amount)}. No se movió nada de tu plata.`,
        )
        .catch(() => undefined);
    }
    return r;
  });
  revalidatePath(path);
  if (!res.ok) {
    const text = res.reason === 'expired' ? REASONS.expired : REASONS.already_done;
    redirect(`${path}?error=${encodeURIComponent(text)}`);
  }
  redirect(path);
}
