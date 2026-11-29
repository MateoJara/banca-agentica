// Prueba del guion del video (docs/GUION.md) de punta a punta, con las mismas funciones que usan el
// panel, el chat web y /aprobar. Cada paso corre en su propio withDemoState y entre pasos se borra la
// memoria del proceso, como si Vercel atendiera cada petición en una instancia distinta (D11).
// Si esta prueba se pone en rojo, la demo que se va a grabar está rota: el nombre del paso dice dónde.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getNotifier } from '@/lib/agent';
import { getBelo, getBeloMock, LAURA_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { setDollarRate, simulateTransaction } from '@/lib/watcher';

const storage = memoryStorage();

// Lo que vive en memoria del proceso: se borra para simular otra instancia de Vercel
const GLOBALS = ['beloMock', 'beloMcp', 'demoClockMs', 'demoWatcher', 'orchestratorShared', 'notifier'];
function otraInstancia() {
  const g = globalThis as Record<string, unknown>;
  for (const k of GLOBALS) delete g[k];
}

// Un paso del guion = una petición
async function paso<T>(fn: () => Promise<T>): Promise<T> {
  otraInstancia();
  return withDemoState(fn, storage);
}

// Lo que Laura escribe en el chat web
const escribe = (text: string) =>
  paso(async () => (await processInbound({ channel: 'web', from: LAURA_ID, text, at: new Date().toISOString() })).reply);

// Todo lo que el agente le ha dicho a Laura (avisos y respuestas)
const conversacion = () =>
  paso(async () =>
    getNotifier()
      .list(LAURA_ID)
      .filter((m) => m.from === 'agente')
      .map((m) => m.text)
      .join('\n---\n'),
  );

let ref = '';

// El guion corre con el Belo simulado directo y por MCP (las herramientas de Belo): debe dar lo mismo
describe.each(['mock', 'mcp'])('guion del video, de punta a punta (BELO_MODE=%s)', (mode) => {
  beforeAll(async () => {
    process.env.BELO_MODE = mode;
    await paso(resetDemo);
  });
  afterAll(() => {
    delete process.env.BELO_MODE;
  });

  it(`usa el Belo ${mode === 'mcp' ? 'por MCP' : 'directo'}`, async () => {
    const nombre = await paso(async () => getBelo().constructor.name);
    expect(nombre).toBe(mode === 'mcp' ? 'BeloMcpClient' : 'BeloMock');
  });

  it('C1: "saldo" muestra los saldos iniciales de Laura', async () => {
    const r = await escribe('saldo');
    expect(r).toContain('$1.450.000');
    expect(r).toContain('120,50');
  });

  it('C2a: con el dólar a $4.200 le llega su pago de USD 1.800 y el agente propone repartirlo', async () => {
    await paso(async () => runPipeline(LAURA_ID, await setDollarRate('4200')));
    await paso(async () =>
      runPipeline(LAURA_ID, await simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' })),
    );

    const chat = await conversacion();
    expect(chat).toContain('¡Te llegó tu pago de USD 1.800!');
    expect(chat).toContain('Impuestos: USD 270 (15%)');
    expect(chat).toContain('Ahorro: USD 360 (20%)');
    expect(chat).toContain('USD 1.170 a pesos, son $4.914.000 con el dólar a $4.200');
    // Un solo reparto, aunque cada paso corrió en otra instancia
    expect(chat.match(/Te propongo repartirlo/g)).toHaveLength(1);
  });

  it('C2b: "sí, adelante" crea la cotización y manda el link de aprobación', async () => {
    const r = await escribe('sí, adelante');
    const m = r.match(/\/aprobar\/(op-[a-z0-9]+)/);
    expect(m, `la respuesta a "sí, adelante" no trae el link: ${r}`).not.toBeNull();
    ref = m![1];
    expect(r).not.toMatch(/\b\d{6}\b/); // el código nunca va en el chat
  });

  it('C2b: un código equivocado no mueve nada', async () => {
    const res = await paso(async () => {
      const code = getBeloMock().getApprovalCode(ref)!;
      return getOrchestrator().approveOperation(ref, code === '000000' ? '111111' : '000000');
    });
    expect(res).toMatchObject({ ok: false, reason: 'bad_code' });
    expect(await escribe('saldo')).toContain('1.920,50 USDT'); // 120,50 + 1.800, sin cambiar nada
  });

  it('C2b: con el código correcto la operación se completa y los saldos cambian', async () => {
    const res = await paso(async () => getOrchestrator().approveOperation(ref, getBeloMock().getApprovalCode(ref)!));
    expect(res.ok).toBe(true);
    const saldo = await escribe('saldo');
    expect(saldo).toContain('$6.364.000'); // 1.450.000 + 4.914.000
    expect(saldo).toContain('750,50 USDT'); // 1.920,50 - 1.170 (impuestos y ahorro siguen en dólares)
  });

  it('C2b: "metas" muestra que el Ahorro en dólares avanzó', async () => {
    const r = await escribe('metas');
    expect(r).toContain('Ahorro: 1.560,00 USDT de 5.000,00 USDT (31%)'); // 1.200 + 360
  });

  it('C3: "¿me alcanza para unos tenis de 280 mil?" responde con números', async () => {
    const r = await escribe('¿me alcanza para unos tenis de 280 mil?');
    expect(r).toMatch(/^Sí/);
    expect(r).toContain('$5.784.000'); // 6.364.000 - 280.000 - 300.000 de colchón
  });

  it('C3: "por qué" muestra la regla y la cuenta', async () => {
    const r = await escribe('por qué');
    expect(r).toContain('Regla: reparto de tu pago');
    expect(r).toContain('USD 1.800 − 15% impuestos (USD 270) − 20% ahorro (USD 360) = USD 1.170 × $4.200 = $4.914.000');
  });

  it('Reiniciar deja todo listo para grabar otra vez', async () => {
    await paso(resetDemo);
    expect(await escribe('saldo')).toContain('$1.450.000');
    expect(await escribe('sí, adelante')).toMatch(/no tienes/i);
  });
});
