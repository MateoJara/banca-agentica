// Revisión del dom 29: si Francisco dice "sí, adelante" al reparto del pago pero todavía no aprueba en
// Belo, y el dólar sube, la alerta no puede contar como libres los dólares que ya van para impuestos,
// ahorro y el mes. Antes decía "Tienes USD 1.820,50 libres".
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getNotifier } from '@/lib/agent';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { setDollarRate, simulateTransaction } from '@/lib/watcher';

const storage = memoryStorage();
const GLOBALS = ['beloMock', 'beloMcp', 'demoClockMs', 'demoWatcher', 'orchestratorShared', 'notifier'];
async function paso<T>(fn: () => Promise<T>): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  for (const k of GLOBALS) delete g[k];
  return withDemoState(fn, storage);
}

describe('alerta del dólar con el reparto del pago sin aprobar', () => {
  beforeAll(() => paso(resetDemo));
  afterAll(() => paso(resetDemo));

  it('descuenta lo que el reparto ya tiene comprometido', async () => {
    await paso(async () =>
      runPipeline(FRANCISCO_ID, await simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' })),
    );
    await paso(async () => processInbound({ channel: 'web', from: FRANCISCO_ID, text: 'sí, adelante', at: new Date().toISOString() }));
    await paso(async () => runPipeline(FRANCISCO_ID, await setDollarRate('4200')));
    const chat = await paso(async () =>
      getNotifier()
        .list(FRANCISCO_ID)
        .map((m) => m.text)
        .join('\n'),
    );
    // 1.920,50 en saldo − 100 ya en Ahorro − 750 del mes − 270 impuestos − 360 ahorro = 440,50 (igual que en el guion)
    expect(chat).toContain('Tienes USD 440,50 libres, sin contar impuestos ni ahorro.');
    expect(chat).not.toContain('1.820,50');
  });
});
