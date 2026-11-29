// D32: Francisco le pide un pago al agente, lo aprueba y se debita; queda en el historial (tabla movimientos) y
// el agente lo puede consultar: "¿qué pagos hiciste?", "mis movimientos", "¿cuánto le he enviado a mamá?",
// "¿en qué he gastado?". La tarjeta de /resumen sale del mismo historial (agentMonth).
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getNotifier } from '@/lib/agent';
import { agentMonth, parseHistoryQuery } from '@/lib/agent/history-chat';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { syncHistory } from '@/lib/dashboard/sync';
import { currentDemoKey, memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { historyStore } from '@/lib/db/history-store';
import { getOrchestrator } from '@/lib/orchestrator';
import { explainResult } from '@/lib/agent/explainer';
import { nowIso } from '@/lib/watcher/clock';

const storage = memoryStorage();
const GLOBALS = ['beloMock', 'beloMcp', 'demoClockMs', 'demoWatcher', 'orchestratorShared', 'notifier'];
async function paso<T>(fn: () => Promise<T>): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  for (const k of GLOBALS) delete g[k];
  return withDemoState(fn, storage);
}
const escribe = (text: string) =>
  paso(async () => (await processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() })).reply);

async function pagaYAprueba(pedido: string): Promise<string> {
  await escribe(pedido);
  const r = await escribe('sí, adelante');
  const ref = /\/aprobar\/(op-[a-z0-9]+)/.exec(r)?.[1];
  expect(ref, r).toBeTruthy();
  return paso(async () => {
    const res = await getOrchestrator().approveOperation(ref!, getBeloMock().getApprovalCode(ref!)!);
    expect(res.ok).toBe(true);
    if (!res.ok) return '';
    // Lo mismo que avisa /aprobar en el chat al terminar
    const text = explainResult(res.operation, res.proposal);
    await getNotifier().notify(FRANCISCO_ID, text);
    return text;
  });
}

describe('consultas del historial en el chat (D32)', () => {
  beforeEach(() => paso(resetDemo));

  it('el pago aprobado se debita, avisa que quedó en el historial y se puede consultar', async () => {
    const hecho = await pagaYAprueba('mándale 50 mil a mamá');
    expect(hecho).toContain('Quedó en tu historial y cuenta en tu resumen.');
    expect(await escribe('saldo')).toContain('$1.400.000'); // 1.450.000 − 50.000: se debitó

    const pagos = await escribe('¿Qué pagos hiciste?');
    expect(pagos).toContain('Este mes, con tu aprobación, pagaste o enviaste $50.000:');
    expect(pagos).toMatch(/Envío a Mamá: \$50\.000 \(hecho\)/);
    expect(pagos).toContain('/historial');

    expect(await escribe('¿cuánto le he enviado a mamá?')).toMatch(/A mamá le has pagado o enviado \$50\.000 en total \(1 vez\)/);

    const movs = await escribe('mis movimientos');
    expect(movs).toMatch(/Envío a Mamá: −\$50\.000 · lo movió el agente/);

    const gastos = await escribe('¿en qué he gastado?');
    expect(gastos).toContain('con tu aprobación pagué o envié por ti $50.000');
  });

  it('la tarjeta de /resumen cuenta lo mismo que el chat', async () => {
    await pagaYAprueba('mándale 50 mil a mamá');
    await pagaYAprueba('cambia 10 dólares a pesos');
    const a = await paso(async () => agentMonth(await syncHistory(currentDemoKey(), historyStore()), nowIso()));
    expect(a.paidCop).toBe('50000.00');
    expect(a.changedUsdt).toBe('10.00');
    expect(a.moves.map((m) => m.kind).sort()).toEqual(['cambio', 'pago']);
  });

  it('historial por persona: a quién le envió y de quién recibió plata', async () => {
    await pagaYAprueba('mándale 50 mil a mamá');

    const enviados = await escribe('¿A quién le he enviado plata?');
    expect(enviados).toContain('A quién le has enviado o pagado plata (todo tu historial):');
    expect(enviados).toMatch(/• Mamá \(@mama-gomez\): le enviaste \$50\.000 \(1 vez\) · último/);
    expect(enviados).toMatch(/• Daniel \(@daniel-apto\): le enviaste \$[\d.]+ \(\d+ veces\)/); // arriendo del historial de ejemplo
    expect(enviados).not.toContain('te envió');

    const recibidos = await escribe('¿Quién me ha enviado plata?');
    expect(recibidos).toContain('Quién te ha enviado plata (todo tu historial):');
    expect(recibidos).toMatch(/Estudio Norte \(@estudio-norte\): te envió \$[\d.]+/);
    expect(recibidos).not.toContain('Mamá');

    for (const frase of ['historial de contactos', 'historial de transferencias', '¿con quién he movido plata?']) {
      expect(await escribe(frase)).toContain('Con quién has movido plata (todo tu historial):');
    }
    // La lista de contactos sigue siendo otra cosa
    expect(await escribe('mis contactos')).toContain('Tus contactos de Belo:');
  });

  it('sin movimientos del agente lo dice, y no confunde otras frases', async () => {
    expect(await escribe('¿qué pagos hiciste?')).toContain('Este mes todavía no he movido nada de tu plata.');
    expect(parseHistoryQuery('¿qué pagos tengo?')).toBeNull(); // eso son los recordatorios
    expect(parseHistoryQuery('mándale 50 mil a mamá')).toBeNull();
  });
});
