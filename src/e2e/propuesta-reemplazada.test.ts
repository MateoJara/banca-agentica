// Revisión del dom 29 (punto 4): cuando un pedido nuevo deja de lado la propuesta que esperaba respuesta,
// el chat lo dice. Antes "mándale 50 mil a mamá" y luego "cambia 10 dólares a pesos" dejaba la de mamá
// vencida en la bitácora sin ningún mensaje. Sigue habiendo una sola propuesta viva (D15).
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';

const storage = memoryStorage();
const GLOBALS = ['beloMock', 'beloMcp', 'demoClockMs', 'demoWatcher', 'orchestratorShared', 'notifier'];
async function paso<T>(fn: () => Promise<T>): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  for (const k of GLOBALS) delete g[k];
  return withDemoState(fn, storage);
}
const escribe = (text: string) =>
  paso(() => processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() }));
const vivas = () => paso(async () => getOrchestrator().listLog(FRANCISCO_ID).filter((e) => e.proposal.status === 'proposed').length);

describe('propuesta reemplazada: se avisa en el chat', () => {
  beforeEach(() => paso(resetDemo));

  it('un envío y después un cambio de dólares', async () => {
    await escribe('mándale 50 mil a mamá');
    const r = await escribe('cambia 10 dólares a pesos');
    expect(r.reply).toContain('Dejé de lado la propuesta de $50.000; no se movió nada.');
    expect(r.card).toMatchObject({ kind: 'proposal', notice: ['Dejé de lado la propuesta de $50.000; no se movió nada.'] });
    expect(await vivas()).toBe(1);
  });

  it('un cambio de dólares y después un envío', async () => {
    await escribe('cambia 10 dólares a pesos');
    const r = await escribe('mándale 50 mil a mamá');
    expect(r.reply).toContain('Dejé de lado la propuesta de 10,00 USDT; no se movió nada.');
    expect(r.card).toMatchObject({ kind: 'proposal', notice: ['Dejé de lado la propuesta de 10,00 USDT; no se movió nada.'] });
    expect(await vivas()).toBe(1);
  });

  it('sin nada esperando no aparece el aviso', async () => {
    const r = await escribe('mándale 50 mil a mamá');
    expect(r.reply).not.toContain('Dejé de lado');
  });
});
