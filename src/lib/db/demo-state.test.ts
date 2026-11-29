// El estado de la demo sobrevive a un cambio de instancia (como en Vercel).
import { beforeEach, describe, expect, it } from 'vitest';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { advanceClock, getClock, simulateTransaction } from '@/lib/watcher';
import { memoryStorage, registerDemoPart, VersionConflictError, withDemoState } from './demo-state';

// Simula otra instancia: borra todo lo que vive en memoria del proceso
function wipeMemory() {
  const g = globalThis as Record<string, unknown>;
  delete g.beloMock;
  delete g.demoClockMs;
  delete g.demoWatcher;
}

const colt = async () => (await getBeloMock().getBalances(FRANCISCO_ID)).find((b) => b.currency === 'COLt')!.available;

describe('withDemoState', () => {
  beforeEach(wipeMemory);

  it('una cotización hecha en una instancia se aprueba en otra', async () => {
    const storage = memoryStorage();
    const preview = await withDemoState(
      () =>
        getBeloMock().previewTransfer({
          userId: FRANCISCO_ID,
          kind: 'convert',
          amount: { amount: '450000.00', currency: 'COLt' },
          to: { currency: 'USDT' },
          idemKey: 'francisco:idle_balance:2026-11-28',
        }),
      storage,
    );
    const code = getBeloMock().getApprovalCode(preview.beloRef)!;

    wipeMemory();
    const result = await withDemoState(() => getBeloMock().approve(preview.beloRef, code), storage);
    expect(result).toMatchObject({ ok: true, tx: { status: 'success' } });

    wipeMemory();
    expect(await withDemoState(colt, storage)).toBe('1000000.00');
  });

  it('el reloj y el vigía siguen igual en otra instancia: el saldo ocioso sale una sola vez', async () => {
    const storage = memoryStorage();
    await withDemoState(() => simulateTransaction({ kind: 'expense', amount: '23400' }), storage);
    wipeMemory();
    const first = await withDemoState(() => advanceClock(4), storage);
    expect(first.map((e) => e.kind)).toEqual(['idle_balance']);

    wipeMemory();
    expect(await withDemoState(getClock, storage)).toBe('2026-11-28T13:00:00-05:00');
    wipeMemory();
    expect(await withDemoState(() => advanceClock(1), storage)).toEqual([]);
  });

  it('solo guarda si algo cambió', async () => {
    const storage = memoryStorage();
    await withDemoState(colt, storage);
    await withDemoState(colt, storage);
    expect(storage.rows.get('francisco')!.version).toBe(1);
  });

  it('conserva las partes que esta petición no registró', async () => {
    const storage = memoryStorage();
    await storage.save('francisco', { orchestrator: { proposals: ['p1'] } }, null);
    await withDemoState(() => simulateTransaction({ kind: 'income', amount: '1000' }), storage);
    expect(storage.rows.get('francisco')!.data.orchestrator).toEqual({ proposals: ['p1'] });
  });

  it('si otra instancia guardó primero, falla en vez de pisar', async () => {
    const storage = memoryStorage();
    let n = 0;
    registerDemoPart('contador', { dump: () => n, load: (d) => (n = typeof d === 'number' ? d : 0) });
    await expect(
      withDemoState(async () => {
        n += 1;
        await storage.save('francisco', { contador: 99 }, null); // la otra instancia
      }, storage),
    ).rejects.toBeInstanceOf(VersionConflictError);
  });

  it('uno anidado no se queda esperando al de afuera', async () => {
    const storage = memoryStorage();
    const out = await withDemoState(() => withDemoState(async () => 'adentro', storage), storage);
    expect(out).toBe('adentro');
  });

  it('sin almacenamiento (sin llaves) solo corre la función', async () => {
    expect(await withDemoState(async () => 'ok', null)).toBe('ok');
  });
});
