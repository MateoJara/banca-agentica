// Recorrido guiado desde el chat: cada botón hace el mismo paso del panel y el agente responde en el chat.
// Si un paso va fuera de orden no hace nada y devuelve una pista, para que la demo nunca parezca rota.
import { beforeEach, describe, expect, it } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { getOrchestrator } from '@/lib/orchestrator';
import { runDemoStep } from './demo-actions';
import { EMPIEZA_POR_EL_PAGO, RESPONDE_PRIMERO } from './demo-steps-text';

const chat = () =>
  getNotifier()
    .list(FRANCISCO_ID)
    .map((m) => m.text)
    .join('\n---\n');

// Francisco dice "sí, adelante" y aprueba con el código del correo simulado
async function apruebaLoPendiente() {
  const r = await getOrchestrator().answerProposal(FRANCISCO_ID, 1);
  if (r.kind !== 'awaiting_approval') throw new Error(`no quedó esperando aprobación: ${r.kind}`);
  const ref = r.operation.beloRef;
  const res = await getOrchestrator().approveOperation(ref, getBeloMock().getApprovalCode(ref)!);
  expect(res.ok).toBe(true);
}

beforeEach(async () => {
  await runDemoStep('reiniciar');
});

describe('recorrido guiado', () => {
  it('en orden: pago → aprobar → dólar alto → aprobar → pasa un día', async () => {
    expect(await runDemoStep('pago')).toEqual({ ok: true });
    expect(chat()).toContain('¡Te llegó tu pago de USD 1.800!');
    await apruebaLoPendiente();
    expect(await runDemoStep('dolar-alto')).toEqual({ ok: true });
    expect(chat()).toContain('Ojo: el dólar está a $4.200');
    await apruebaLoPendiente();
    expect(await runDemoStep('dia-siguiente')).toEqual({ ok: true });
    expect(chat()).toContain('Te recuerdo: Internet vence mañana (30 nov).');
  });

  it('fuera de orden: con el reparto sin responder, ② y ③ piden responder primero y no hacen nada', async () => {
    await runDemoStep('pago');
    expect(await runDemoStep('dolar-alto')).toEqual({ ok: false, error: RESPONDE_PRIMERO });
    expect(await runDemoStep('dia-siguiente')).toEqual({ ok: false, error: RESPONDE_PRIMERO });
    expect(await runDemoStep('pago')).toEqual({ ok: false, error: RESPONDE_PRIMERO });
    expect(chat()).not.toContain('Ojo: el dólar');
    expect(getOrchestrator().pendingProposal(FRANCISCO_ID)?.ruleType).toBe('income_split'); // no se venció
  });

  it('② antes de ①: pide empezar por el pago', async () => {
    expect(await runDemoStep('dolar-alto')).toEqual({ ok: false, error: EMPIEZA_POR_EL_PAGO });
  });

  it('reiniciar deja todo limpio', async () => {
    await runDemoStep('pago');
    expect(await runDemoStep('reiniciar')).toEqual({ ok: true });
    expect(chat()).toBe('');
  });

  it('un paso desconocido no hace nada', async () => {
    expect(await runDemoStep('otro' as never)).toEqual({ ok: false, error: 'Paso desconocido' });
  });
});
