// "Descargar mis datos" y "Borrar mis datos": solo con el propio Francisco, nunca la fila de WhatsApp.
import { beforeEach, describe, expect, it } from 'vitest';
import { runDemoStep } from '@/app/chat/demo-actions';
import { resetDemo } from '@/app/panel/demo';
import { getNotifier } from '@/lib/agent';
import { FRANCISCO_ID, getBeloMock } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getOrchestrator } from '@/lib/orchestrator';
import { updateRules } from '@/lib/rules/store';
import { checkOwnSession, collectMyData, NOT_OWN_SESSION } from './my-data';

const UUID = '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b';

describe('checkOwnSession', () => {
  it('una sesión propia en local (sin base) sí', () => {
    expect(checkOwnSession(UUID, {}, false)).toEqual({ ok: true, key: `s:${UUID}` });
  });
  it('una sesión propia en producción con DEMO_PER_SESSION=1 sí', () => {
    expect(checkOwnSession(UUID, { DEMO_PER_SESSION: '1' }, true).ok).toBe(true);
  });
  it('con base y sin DEMO_PER_SESSION todos comparten la fila de WhatsApp: no', () => {
    expect(checkOwnSession(UUID, {}, true)).toEqual({ ok: false, reason: NOT_OWN_SESSION });
  });
  it.each([
    ['modo grabación (fila de WhatsApp)', 'francisco'],
    ['sin cookie', undefined],
    ['cookie inventada', '../francisco'],
    ['cookie vacía', ''],
  ])('%s: no', (_name, session) => {
    expect(checkOwnSession(session, { DEMO_PER_SESSION: '1' }, true).ok).toBe(false);
  });
});

describe('collectMyData', () => {
  beforeEach(async () => {
    await resetDemo();
  });

  it('trae la conversación, las reglas y su historial, las metas y las propuestas', async () => {
    await processInbound({ channel: 'web', from: FRANCISCO_ID, text: 'saldo', at: new Date().toISOString() });
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    const d = await collectMyData();
    expect(d.conversacion.some((m) => m.de === 'francisco' && m.texto === 'saldo')).toBe(true);
    expect(d.reglas.find((r) => r.tipo === 'idle_balance')?.parametros.cushion).toBe('500000');
    expect(d.cambiosDeReglas[0].changes[0]).toMatchObject({ field: 'cushion', to: '500000' });
    expect(d.metas.map((m) => m.name)).toContain('Ahorro');
    expect(d.saldosFicticios.length).toBeGreaterThan(0);
  });

  it('nunca trae el código de aprobación', async () => {
    // Le llega el pago y dice "sí, adelante": queda una operación esperando el código
    await runDemoStep('pago');
    const r = await getOrchestrator().answerProposal(FRANCISCO_ID, 1);
    if (r.kind !== 'awaiting_approval') throw new Error(`no quedó esperando aprobación: ${r.kind}`);
    const ref = r.operation.beloRef;
    expect((await collectMyData()).propuestasYOperaciones.some((p) => p.operacion?.referencia === ref)).toBe(true);
    const code = getBeloMock().getApprovalCode(ref)!;
    expect(code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(await collectMyData())).not.toContain(code);
  });

  it('después de borrar (Reiniciar) no queda la conversación ni los cambios', async () => {
    await processInbound({ channel: 'web', from: FRANCISCO_ID, text: 'saldo', at: new Date().toISOString() });
    updateRules(FRANCISCO_ID, { cushion: '500000' });
    await resetDemo();
    const d = await collectMyData();
    expect(d.conversacion).toEqual([]);
    expect(d.cambiosDeReglas).toEqual([]);
    expect(getNotifier().list(FRANCISCO_ID)).toEqual([]);
  });
});
