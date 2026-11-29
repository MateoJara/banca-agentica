// Código de aprobación por correo (Belo simulado). Belo real manda el código al correo de la persona; en la
// demo, /aprobar lo mostraba en pantalla ("correo simulado"). Con esto, para el Francisco de WhatsApp (fila
// "francisco": WhatsApp, correo y quien graba con ?modo=grabacion) el código llega de verdad a su correo,
// enviado por el script de Gmail (scripts/gmail-facturas.gs, función doPost publicada como app web).
// Las sesiones propias del navegador (D16: jurado, equipo) siguen viendo el código en pantalla.
// Si el correo falla, /aprobar vuelve a mostrar el código: la demo no se traba.
import { registerDemoPart, currentDemoKey } from '@/lib/db/demo-state';
import { DEFAULT_DEMO_KEY } from '@/lib/db/demo-session';

type Env = Record<string, string | undefined>;
export type ApprovalMailConfig = { url: string; token: string; to: string };

/** null si falta algo: entonces nada cambia y el código se ve en /aprobar como siempre. */
export function approvalMailConfig(env: Env = process.env): ApprovalMailConfig | null {
  const url = env.APPROVAL_MAIL_URL?.trim();
  const token = env.CORREO_WEBHOOK_SECRET?.trim();
  const to = env.APPROVAL_EMAIL_TO?.trim();
  if (!url?.startsWith('https://') || !token || !to?.includes('@')) return null;
  return { url, token, to };
}

/** "francisco.demo@gmail.com" → "fr***@gmail.com" (para mostrar a dónde llegó sin exponer la dirección). */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 2)}***@${domain ?? ''}`;
}

export type MailStatus = 'sent' | 'failed';

// ref de la operación → si su último código salió por correo. Viaja con el estado de la demo (Supabase).
const status = new Map<string, MailStatus>();
registerDemoPart('approvalMail', {
  dump: () => Object.fromEntries(status),
  load: (data) => {
    status.clear();
    for (const [ref, s] of Object.entries((data ?? {}) as Record<string, MailStatus>)) {
      if (s === 'sent' || s === 'failed') status.set(ref, s);
    }
  },
});

export function approvalMailStatus(ref: string): MailStatus | undefined {
  return status.get(ref);
}

/** true si el código de esta operación se manda por correo: hay configuración y es el Francisco de WhatsApp. */
export function emailsApprovalCode(env: Env = process.env): boolean {
  return approvalMailConfig(env) !== null && currentDemoKey() === DEFAULT_DEMO_KEY;
}

export type ApprovalMail = { ref: string; code: string; what: string; resent?: boolean };

function mailText(m: ApprovalMail): { subject: string; body: string } {
  return {
    subject: `${m.resent ? 'Nuevo código' : 'Tu código'} de aprobación de Belo (simulado): ${m.code}`,
    body: [
      `Tu código de aprobación es ${m.code}.`,
      '',
      `Operación: ${m.what}.`,
      'Escríbelo en la pantalla de aprobación (Aprobar en Belo). Vence con la operación, en unos 15 minutos.',
      m.resent ? 'El código anterior ya no sirve.' : '',
      '',
      'Nunca compartas este código. Belita, tu agente de ahorro, nunca te lo va a pedir por chat ni por WhatsApp.',
      '',
      'Demo del hackathon 30X: Belo simulado, no se mueve dinero real.',
    ]
      .filter((l, i, all) => l !== '' || all[i - 1] !== '')
      .join('\n'),
  };
}

/**
 * Manda el código al correo configurado y guarda si salió. Nunca lanza: si falla, /aprobar lo muestra.
 * Solo actúa para el Francisco de WhatsApp (emailsApprovalCode).
 */
export async function mailApprovalCode(m: ApprovalMail, env: Env = process.env, fetchFn: typeof fetch = fetch): Promise<MailStatus | null> {
  const config = approvalMailConfig(env);
  if (!config || currentDemoKey() !== DEFAULT_DEMO_KEY) return null;
  try {
    // Apps Script no deja leer encabezados: la clave va en el cuerpo. Responde con un redirect que fetch sigue.
    const res = await fetchFn(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: config.token, to: config.to, ...mailText(m) }),
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    const ok = res.ok && text.trim().startsWith('ok');
    if (!ok) console.error('[agent/approval-mail] el script de Gmail no envió el código:', res.status, text.slice(0, 120));
    status.set(m.ref, ok ? 'sent' : 'failed');
  } catch (err) {
    console.error('[agent/approval-mail] no se pudo enviar el código:', err instanceof Error ? err.message : err);
    status.set(m.ref, 'failed');
  }
  return status.get(m.ref)!;
}

/** Para las pruebas y Reiniciar. */
export function resetApprovalMail(): void {
  status.clear();
}
