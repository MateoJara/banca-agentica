// /historial: un cambio de pesos a dólares se ve como tal y no cuenta en "Cambiaste a pesos".
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { getDashboard } from '@/lib/dashboard/data';
import { getPaymentHistory } from '@/lib/dashboard/payments';
import { getOrchestrator } from '@/lib/orchestrator';
import { simulateTransaction } from '@/lib/watcher';

const storage = memoryStorage();
const paso = <T,>(fn: () => Promise<T>) => withDemoState(fn, storage);
const escribe = (text: string) =>
  paso(async () => (await processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() })).reply);

async function aprueba(text: string) {
  await escribe(text);
  const link = await escribe('sí, adelante');
  const ref = link.match(/aprobar\/([^\s/?]+)/)?.[1];
  if (!ref) return; // un abono a un sobre no pasa por Belo
  const res = await paso(() => getOrchestrator().approveOperation(ref, getBeloMock().getApprovalCode(ref)!));
  expect(res.ok).toBe(true);
}

describe('cambios de moneda en el historial de pagos', () => {
  beforeEach(() => paso(resetDemo));

  it('pesos a dólares y dólares a pesos, cada uno con su dirección', async () => {
    await aprueba('pasa 100 mil a dólares');
    await aprueba('cambia 20 dólares a pesos');
    const h = await paso(() => getPaymentHistory({ kind: 'cambios' }));
    const aDolares = h.shown.find((r) => r.descripcion === 'Conversión a USDT');
    const aPesos = h.shown.find((r) => r.descripcion === 'Conversión a COLt');
    expect(aDolares).toMatchObject({ label: 'Cambio de pesos a dólares', moneda: 'COLt', monto: '100000.00' });
    expect(aPesos).toMatchObject({ label: 'Cambio de dólares a pesos', moneda: 'USDT' });
    // Solo lo que pasó a pesos (USD 20 = $80.000)
    expect(h.totals.changed).toBe('80000.00');
  });
});

describe('"Apartado por el agente" en /resumen', () => {
  beforeEach(() => paso(resetDemo));

  it('cuenta lo que va a un sobre, no los cambios de moneda', async () => {
    const apartado = () => paso(async () => (await getDashboard(FRANCISCO_ID)).kpis.savedByAgent);
    expect(await apartado()).toBe('0.00');
    await aprueba('aparta 200 mil para el viaje');
    expect(await apartado()).toBe('200000.00');
    await aprueba('pasa 100 mil a dólares');
    expect(await apartado()).toBe('200000.00');
  });
});

describe('el pago del cliente', () => {
  beforeEach(() => paso(resetDemo));

  it('"Pago Northwind" llega de @northwind y el historial por persona lo cuenta', async () => {
    await paso(() => simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' }));
    const txs = await paso(() => getBeloMock().listTransactions(FRANCISCO_ID));
    expect(txs.find((t) => t.description === 'Pago Northwind')?.counterparty).toBe('@northwind');
    expect(await escribe('¿quién me ha enviado plata?')).toMatch(/Northwind \(@northwind\): te envió .* · último 28 de nov/);
  });
});
