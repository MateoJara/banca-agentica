// La barra de topes del panel tiene que contar lo mismo que el orquestador: el reparto del pago es una
// conversión desde dólares y cuenta contra los topes por su equivalente en pesos (D15, copValue).
import { beforeEach, describe, expect, it } from 'vitest';
import { runDemoStep } from '@/app/chat/demo-actions';
import { getBitacora } from '@/app/panel/bitacora';
import { capsUsage } from '@/app/panel/overview';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { getOrchestrator, franciscoRules } from '@/lib/orchestrator';
import { nowIso } from '@/lib/watcher/clock';

beforeEach(async () => {
  await runDemoStep('reiniciar');
});

const barra = () => capsUsage(franciscoRules(FRANCISCO_ID), getBitacora(FRANCISCO_ID), nowIso());

describe('barra de topes del panel', () => {
  it('cuenta el reparto del pago aprobado ($3.000.000 a pesos) en el tope del día y del mes', async () => {
    await runDemoStep('pago');
    const r = await getOrchestrator().answerProposal(FRANCISCO_ID, 1);
    if (r.kind !== 'awaiting_approval') throw new Error(`no quedó esperando aprobación: ${r.kind}`);
    const ref = r.operation.beloRef;
    expect((await getOrchestrator().approveOperation(ref, getBeloMock().getApprovalCode(ref)!)).ok).toBe(true);

    const { daily, monthly } = barra();
    expect(daily.used).toBe('3000000.00');
    expect(monthly.used).toBe('3000000.00');
    expect(daily.percent).toBe(38); // 3.000.000 de 8.000.000
  });

  it('también cuenta mientras espera la aprobación, como el orquestador', async () => {
    await runDemoStep('pago');
    await getOrchestrator().answerProposal(FRANCISCO_ID, 1);
    expect(barra().daily.used).toBe('3000000.00');
  });

  it('una propuesta sin responder todavía no cuenta', async () => {
    await runDemoStep('pago');
    expect(barra().daily.used).toBe('0.00');
  });
});
