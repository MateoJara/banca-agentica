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
import { advanceClock, simulateTransaction } from '@/lib/watcher';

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

  it('C2a: tres gastos y 4 h quietas generan la propuesta de saldo ocioso', async () => {
    for (const amount of ['23400', '8200', '47000']) {
      await paso(async () => runPipeline(LAURA_ID, await simulateTransaction({ kind: 'expense', amount })));
    }
    await paso(async () => runPipeline(LAURA_ID, await advanceClock(4)));

    const chat = await conversacion();
    expect(chat).toContain('$1.071.400 sobre tu colchón de $300.000');
    expect(chat).toContain('$535.700');
    expect(chat).toContain('$835.700');
    // Una sola propuesta de saldo ocioso, aunque cada paso corrió en otra instancia
    expect(chat.match(/Te propongo pasar \$535\.700/g)).toHaveLength(1);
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
    expect(await escribe('saldo')).toContain('$1.371.400');
  });

  it('C2b: con el código correcto la operación se completa y los saldos cambian', async () => {
    const res = await paso(async () => getOrchestrator().approveOperation(ref, getBeloMock().getApprovalCode(ref)!));
    expect(res.ok).toBe(true);
    const saldo = await escribe('saldo');
    expect(saldo).toContain('$835.700');
    expect(saldo).toContain('254,42'); // 120,50 + 535.700 / 4.000
  });

  it('C2b: "metas" muestra que el Viaje avanzó', async () => {
    const r = await escribe('metas');
    expect(r).toMatch(/Viaje/);
    expect(r).not.toMatch(/Viaje:? 31%/);
  });

  it('C3: "¿me alcanza para unos tenis de 280 mil?" responde con números', async () => {
    const r = await escribe('¿me alcanza para unos tenis de 280 mil?');
    expect(r).toMatch(/^Sí/);
    expect(r).toContain('$255.700');
  });

  it('C3: "por qué" muestra la regla y la cuenta', async () => {
    const r = await escribe('por qué');
    expect(r).toContain('saldo ocioso');
    expect(r).toContain('1.071.400 × 50% = 535.700');
  });

  it('Reiniciar deja todo listo para grabar otra vez', async () => {
    await paso(resetDemo);
    expect(await escribe('saldo')).toContain('$1.450.000');
    expect(await escribe('sí, adelante')).toMatch(/no tienes/i);
  });
});
