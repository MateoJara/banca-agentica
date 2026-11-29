// Derechos de la Ley 1581 en la demo (/privacidad, P2): "Descargar mis datos" y "Borrar mis datos".
// Solo sobre la Laura de la sesión de quien lo pide (D16). Nunca la fila "laura" compartida (WhatsApp y
// grabación), porque ahí están los mensajes de otras personas. Sin códigos de aprobación ni llaves.
import { LAURA_ID, getBelo } from '@/lib/belo';
import { getNotifier } from '@/lib/agent';
import { DEFAULT_DEMO_KEY, demoKeyFor, isDemoSessionId, RECORDING_SESSION } from '@/lib/db/demo-session';
import { getOrchestrator } from '@/lib/orchestrator';
import { getRules, rulesHistory } from '@/lib/rules/store';
import { nowIso } from '@/lib/watcher/clock';
import { getBitacora } from '@/app/panel/bitacora';

export type SessionCheck = { ok: true; key: string } | { ok: false; reason: string };

export const NOT_OWN_SESSION =
  'Esto solo funciona con tu propia Laura. Abre la demo en tu navegador (no en modo grabación) e intenta de nuevo.';

/**
 * ¿Esta petición tiene su propia Laura? Igual que lib/db/demo-state: con Supabase hace falta
 * DEMO_PER_SESSION=1; sin Supabase (local) cada sesión ya tiene la suya.
 */
export function checkOwnSession(sessionId: string | undefined, env: Record<string, string | undefined>, hasDb: boolean): SessionCheck {
  if (!isDemoSessionId(sessionId) || sessionId === RECORDING_SESSION) return { ok: false, reason: NOT_OWN_SESSION };
  if (hasDb && env.DEMO_PER_SESSION !== '1') return { ok: false, reason: NOT_OWN_SESSION };
  const key = demoKeyFor(sessionId);
  return key === DEFAULT_DEMO_KEY ? { ok: false, reason: NOT_OWN_SESSION } : { ok: true, key };
}

/** Todo lo que la app guarda de esta sesión, legible. Correr dentro de withDemoState. */
export async function collectMyData() {
  const belo = getBelo();
  const [balances, transactions] = await Promise.all([
    belo.getBalances(LAURA_ID).catch(() => []),
    belo.listTransactions(LAURA_ID).catch(() => []),
  ]);
  return {
    queEsEsto:
      'Los datos que la demo "Agente de ahorro" (Hackathon 30X) guarda de tu sesión. Laura es una usuaria inventada: ' +
      'saldos y movimientos son ficticios. Lo único tuyo son los mensajes que escribiste en el chat.',
    generado: nowIso(),
    conversacion: getNotifier()
      .list(LAURA_ID)
      .map(({ from, text, at }) => ({ de: from, texto: text, hora: at })),
    reglas: getRules(LAURA_ID).map(({ type, active, params }) => ({ tipo: type, activa: active, parametros: params })),
    cambiosDeReglas: rulesHistory(LAURA_ID),
    metas: getOrchestrator().envelopes(LAURA_ID),
    propuestasYOperaciones: getBitacora(LAURA_ID).map(({ proposal, operation }) => ({
      propuesta: proposal,
      operacion: operation ? { referencia: operation.beloRef, estado: operation.status, actualizada: operation.updatedAt } : null,
    })),
    saldosFicticios: balances,
    movimientosFicticios: transactions,
  };
}
