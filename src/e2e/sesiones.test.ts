// Varios jurados a la vez (D16): cada navegador tiene su propio Francisco en su propia fila del estado de la
// demo. Esta prueba corre el flujo completo (pago → propuesta → "sí, adelante" → /aprobar con código) en
// dos sesiones intercaladas y comprueba que ninguna ve, aprueba ni cambia lo de la otra. Cada paso es una
// petición en otra instancia de Vercel (se borra la memoria del proceso), como en guion.test.ts.
import { describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getNotifier } from '@/lib/agent';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { memoryStorage, withDemoState, type DemoStateStorage } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { getRules, updateRules } from '@/lib/rules/store';
import { simulateTransaction } from '@/lib/watcher';

// Lo que vive en memoria del proceso: se borra para simular otra instancia (y otra sesión)
const GLOBALS = ['beloMock', 'beloMcp', 'demoClockMs', 'demoWatcher', 'orchestratorShared', 'notifier', 'rulesOverrides', 'rulesHistory'];
function otraInstancia() {
  const g = globalThis as Record<string, unknown>;
  for (const k of GLOBALS) delete g[k];
}

// Una sesión = su propia fila. Cada llamada = una petición.
function sesion(storage: DemoStateStorage) {
  const paso = <T>(fn: () => Promise<T>) => {
    otraInstancia();
    return withDemoState(fn, storage);
  };
  return {
    paso,
    escribe: (text: string) =>
      paso(async () => (await processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() })).reply),
    llegaElPago: () =>
      paso(async () =>
        runPipeline(FRANCISCO_ID, await simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' })),
      ),
    chat: () =>
      paso(async () =>
        getNotifier()
          .list(FRANCISCO_ID)
          .map((m) => m.text)
          .join('\n---\n'),
      ),
    // Lo que haría /aprobar con el código que muestra el correo simulado de ESTA sesión
    codigo: (ref: string) => paso(async () => getBeloMock().getApprovalCode(ref)),
    aprueba: (ref: string, code: string) => paso(async () => getOrchestrator().approveOperation(ref, code)),
    estado: (ref: string) => paso(async () => getOrchestrator().findByRef(ref)?.operation.status ?? 'no existe'),
  };
}

const refDe = (r: string) => {
  const m = r.match(/\/aprobar\/(op-[a-z0-9]+)/);
  if (!m) throw new Error(`la respuesta no trae el link de /aprobar: ${r}`);
  return m[1];
};

describe('dos jurados a la vez, cada uno con su Francisco', () => {
  it('el flujo completo de una sesión no se ve ni se puede aprobar desde la otra', async () => {
    const a = sesion(memoryStorage());
    const b = sesion(memoryStorage());
    await a.paso(resetDemo);
    await b.paso(resetDemo);

    // A recibe el pago y pide el link; B todavía no ha hecho nada
    await a.llegaElPago();
    expect(await a.chat()).toContain('¡Te llegó tu pago de USD 1.800!');
    expect(await b.chat()).not.toContain('Te llegó tu pago');
    const refA = refDe(await a.escribe('sí, adelante'));

    // B no tiene esa operación: ni el código ni la aprobación funcionan desde su sesión
    expect(await b.estado(refA)).toBe('no existe');
    expect(await b.codigo(refA)).toBeUndefined();
    const codeA = (await a.codigo(refA))!;
    expect(await b.aprueba(refA, codeA)).toMatchObject({ ok: false });
    expect(await a.estado(refA)).toBe('awaiting_approval'); // lo de B no tocó la operación de A

    // B hace su propio flujo en medio del de A
    await b.llegaElPago();
    const refB = refDe(await b.escribe('sí, adelante'));
    expect(refB).not.toBe(refA);

    // Cada uno aprueba con su código; el de una sesión no sirve en la otra
    const codeB = (await b.codigo(refB))!;
    expect((await a.aprueba(refA, codeA)).ok).toBe(true);
    expect(await a.estado(refA)).toBe('success');
    expect(await b.estado(refB)).toBe('awaiting_approval');
    expect((await b.aprueba(refB, codeB)).ok).toBe(true);

    // Los saldos de cada Francisco son los suyos: un solo pago y un solo reparto en cada una
    for (const s of [a, b]) {
      const saldo = await s.escribe('saldo');
      expect(saldo).toContain('$4.450.000'); // 1.450.000 + 3.000.000
      expect(saldo).toContain('1.170,50 USDT'); // 120,50 + 1.800 − 750
    }
  });

  it('las reglas que cambia un jurado no cambian lo que el agente le propone al otro', async () => {
    const a = sesion(memoryStorage());
    const b = sesion(memoryStorage());
    await a.paso(resetDemo);
    await b.paso(resetDemo);

    expect(await a.paso(async () => updateRules(FRANCISCO_ID, { savePercent: '30' }))).toMatchObject({ ok: true });
    expect(await b.paso(async () => getRules(FRANCISCO_ID).find((r) => r.type === 'income_split')?.params.savePercent)).toBe('20');

    await a.llegaElPago();
    await b.llegaElPago();
    expect(await a.chat()).toContain('Ahorro: USD 540 (30%)');
    expect(await b.chat()).toContain('Ahorro: USD 360 (20%)');
  });

  it('Reiniciar en una sesión no borra la otra', async () => {
    const a = sesion(memoryStorage());
    const b = sesion(memoryStorage());
    await a.paso(resetDemo);
    await b.paso(resetDemo);
    await a.llegaElPago();
    await b.llegaElPago();

    await a.paso(resetDemo);
    expect(await a.chat()).toBe('');
    expect(await b.chat()).toContain('¡Te llegó tu pago de USD 1.800!');
    expect(await b.paso(async () => getOrchestrator().pendingProposal(FRANCISCO_ID)?.ruleType)).toBe('income_split');
  });
});
