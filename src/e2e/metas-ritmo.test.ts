// "A tu ritmo llegas en…" (/metas): los abonos que el motor lee de la bitácora tienen que ser los mismos
// que el orquestador sumó a cada sobre. Si no, la fecha estimada no cuadra con lo que Francisco ve.
import { beforeEach, describe, expect, it } from 'vitest';
import { runDemoStep } from '@/app/chat/demo-actions';
import { getBitacora } from '@/app/panel/bitacora';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { goalDeposits, goalEtaFromPace } from '@/lib/engine/goal-eta';
import { getOrchestrator } from '@/lib/orchestrator';
import { nowIso } from '@/lib/watcher/clock';

beforeEach(async () => {
  await runDemoStep('reiniciar');
});

async function apruebaLoPendiente() {
  const r = await getOrchestrator().answerProposal(FRANCISCO_ID, 1);
  if (r.kind !== 'awaiting_approval') return r.kind; // un abono a un sobre puede no pasar por Belo
  const ref = r.operation.beloRef;
  expect((await getOrchestrator().approveOperation(ref, getBeloMock().getApprovalCode(ref)!)).ok).toBe(true);
  return 'aprobada';
}

const sobre = (name: string) => getOrchestrator().envelopes(FRANCISCO_ID).find((e) => e.name === name)!;
const depositos = (name: string) => goalDeposits(sobre(name).id, getBitacora(FRANCISCO_ID), getOrchestrator().envelopes(FRANCISCO_ID));
const suma = (ds: { amount: string }[]) => ds.reduce((s, d) => s + Number(d.amount), 0);

describe('abonos de cada meta, leídos de la bitácora', () => {
  it('el reparto del pago abona USD 360 al Ahorro y USD 270 a Impuestos; la alerta del dólar no abona', async () => {
    const antes = Number(sobre('Ahorro').balance);
    await runDemoStep('pago');
    await apruebaLoPendiente();
    await runDemoStep('dolar-alto');
    await apruebaLoPendiente();
    expect(depositos('Ahorro')).toEqual([{ amount: '360.00', at: expect.any(String) }]);
    expect(suma(depositos('Impuestos'))).toBe(270);
    // Lo que lee el motor es lo que el orquestador sumó al sobre
    expect(Number(sobre('Ahorro').balance) - antes).toBe(suma(depositos('Ahorro')));
  });

  it('con ese abono, a ese ritmo el Ahorro llega en 13 meses', async () => {
    await runDemoStep('pago');
    await apruebaLoPendiente();
    const ahorro = sobre('Ahorro');
    const eta = goalEtaFromPace({ target: ahorro.target!, balance: ahorro.balance, deposits: depositos('Ahorro'), now: nowIso() });
    expect(eta).toMatchObject({ perMonth: '360.00', months: 13 }); // faltan 4.540 (5.000 − 460) / 360
  });

  it('"aparta 200 mil para viaje" abona al Viaje y cuadra con su saldo', async () => {
    const antes = Number(sobre('Viaje').balance);
    await processInbound({ channel: 'web', from: FRANCISCO_ID, text: 'aparta 200 mil para viaje', at: new Date().toISOString() });
    await apruebaLoPendiente();
    const despues = Number(sobre('Viaje').balance);
    expect(despues - antes).toBe(200000);
    expect(suma(depositos('Viaje'))).toBe(200000);
  });

  it('sin abonos no hay depósitos ni fecha', () => {
    expect(depositos('Viaje')).toEqual([]);
  });
});
