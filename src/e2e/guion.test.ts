// Prueba del guion del video (docs/GUION.md) de punta a punta, con las mismas funciones que usan el
// panel, el chat web y /aprobar. Cada paso corre en su propio withDemoState y entre pasos se borra la
// memoria del proceso, como si Vercel atendiera cada petición en una instancia distinta (D11).
// Si esta prueba se pone en rojo, la demo que se va a grabar está rota: el nombre del paso dice dónde.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getNotifier } from '@/lib/agent';
import { getBelo, getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { advanceClock, setDollarRate, simulateTransaction } from '@/lib/watcher';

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

// Lo que Francisco escribe en el chat web
const escribe = (text: string) =>
  paso(async () => (await processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() })).reply);

// Todo lo que el agente le ha dicho a Francisco (avisos y respuestas)
const conversacion = () =>
  paso(async () =>
    getNotifier()
      .list(FRANCISCO_ID)
      .filter((m) => m.from === 'agente')
      .map((m) => m.text)
      .join('\n---\n'),
  );

let linkReparto = '';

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

  it('C1: "saldo" muestra los saldos iniciales de Francisco', async () => {
    const r = await escribe('saldo');
    expect(r).toContain('$1.450.000');
    expect(r).toContain('120,50');
  });

  // Aprueba con el código del "correo" la operación del último link que mandó el agente
  const apruebaElLink = async (r: string, codigoMalo = false) => {
    const m = r.match(/\/aprobar\/(op-[a-z0-9]+)/);
    expect(m, `la respuesta no trae el link: ${r}`).not.toBeNull();
    expect(r).not.toMatch(/\b\d{6}\b/); // el código nunca va en el chat
    const ref = m![1];
    return paso(async () => {
      const code = getBeloMock().getApprovalCode(ref)!;
      const usar = codigoMalo ? (code === '000000' ? '111111' : '000000') : code;
      return getOrchestrator().approveOperation(ref, usar);
    });
  };

  it('C2a: le llega su pago de USD 1.800 y el agente propone repartirlo', async () => {
    await paso(async () =>
      runPipeline(FRANCISCO_ID, await simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' })),
    );

    const chat = await conversacion();
    expect(chat).toContain('¡Te llegó tu pago de USD 1.800!');
    expect(chat).toContain('Impuestos: USD 270 (15%)');
    expect(chat).toContain('Ahorro: USD 360 (20%)');
    expect(chat).toContain('USD 750 a pesos, son $3.000.000 con el dólar a $4.000');
    expect(chat).toContain('Libres: USD 420 en dólares');
    // Un solo reparto, aunque cada paso corrió en otra instancia
    expect(chat.match(/Te propongo repartirlo/g)).toHaveLength(1);
  });

  it('C2b: "sí, adelante" manda el link; un código equivocado no mueve nada', async () => {
    const r = await escribe('sí, adelante');
    linkReparto = r;
    expect(await apruebaElLink(r, true)).toMatchObject({ ok: false, reason: 'bad_code' });
    expect(await escribe('saldo')).toContain('1.920,50 USDT'); // 120,50 + 1.800, sin cambiar nada
  });

  it('C2b: con el código correcto llegan los pesos del mes y el resto sigue en dólares', async () => {
    expect((await apruebaElLink(linkReparto)).ok).toBe(true);
    const saldo = await escribe('saldo');
    expect(saldo).toContain('$4.450.000'); // 1.450.000 + 3.000.000
    expect(saldo).toContain('1.170,50 USDT'); // 1.920,50 - 750
  });

  it('C2b: "metas" muestra que el Ahorro en dólares avanzó', async () => {
    const r = await escribe('metas');
    expect(r).toContain('Ahorro: 460,00 USDT de 5.000,00 USDT (9%)'); // 100 + 360
  });

  it('C3a: con el dólar apenas sobre el promedio el agente no molesta', async () => {
    await paso(async () => runPipeline(FRANCISCO_ID, await setDollarRate('4050'))); // 2,5%: menos del 3% de la regla
    expect(await conversacion()).not.toContain('Ojo: el dólar');
  });

  it('C3b: el dólar sube a $4.200 y el agente propone cambiar la mitad de lo libre', async () => {
    await paso(async () => runPipeline(FRANCISCO_ID, await setDollarRate('4200')));
    const chat = await conversacion();
    expect(chat).toContain('Ojo: el dólar está a $4.200, 6,3% por encima del promedio del mes ($3.950).');
    // Libres = 1.170,50 - 270 de impuestos - 460 de ahorro = 440,50
    expect(chat).toContain('Tienes USD 440,50 libres, sin contar impuestos ni ahorro.');
    expect(chat).toContain('cambiar USD 220,25 hoy: recibes $925.050, unos $55.062 más que al promedio');
  });

  it('C3b: "dale" y la aprobación cambian esa parte', async () => {
    expect((await apruebaElLink(await escribe('dale'))).ok).toBe(true);
    const saldo = await escribe('saldo');
    expect(saldo).toContain('$5.375.050'); // 4.450.000 + 925.050
    expect(saldo).toContain('950,25 USDT'); // 1.170,50 - 220,25
    // Una alerta al día: si el dólar se vuelve a mover hoy, no manda otra
    await paso(async () => runPipeline(FRANCISCO_ID, await setDollarRate('4250')));
    expect((await conversacion()).match(/Ojo: el dólar/g)).toHaveLength(1);
  });

  it('C4: "¿me alcanza para unos tenis de 280 mil?" responde con números', async () => {
    const r = await escribe('¿me alcanza para unos tenis de 280 mil?');
    expect(r).toMatch(/^Sí/);
    expect(r).toContain('$4.795.050'); // 5.375.050 - 280.000 - 300.000 de colchón
  });

  it('C4: "por qué" muestra la regla y la cuenta de la última propuesta', async () => {
    const r = await escribe('por qué');
    expect(r).toContain('Regla: alerta de tasa');
    expect(r).toContain('USD 220,25 × $4.200 = $925.050');
    expect(r).toContain('no una predicción');
  });

  it('C5: al día siguiente le recuerda el internet, que vence mañana, y lo paga con "sí, adelante"', async () => {
    await paso(async () => runPipeline(FRANCISCO_ID, await advanceClock(24))); // sáb 28 → dom 29 nov
    const chat = await conversacion();
    expect(chat).toContain('Te recuerdo: Internet vence mañana (30 nov).');
    expect(chat).toContain('Son $89.900 a @conexion-hogar. Te quedarían $5.285.150 en pesos.');
    expect((await apruebaElLink(await escribe('sí, adelante'))).ok).toBe(true);
    expect(await escribe('saldo')).toContain('$5.285.150');
    // Un pago no es ahorro: la meta del Viaje no se mueve
    expect(await escribe('metas')).toContain('Viaje: $930.000 de $3.000.000 (31%)');
  });

  it('C6: "resumen" cuenta la quincena con las cifras del motor', async () => {
    expect(await escribe('resumen')).toBe(
      [
        'Tu resumen de la quincena (16 al 30 nov):',
        '• Te entraron USD 1.800 y cambiaste USD 970,25 a pesos ($3.925.050)', // 750 del mes + 220,25 de la alerta
        '• Apartaste USD 270 para impuestos y USD 360 para ahorro',
        '• Pagaste Internet ($89.900)',
        '• Gastaste $350.000 por tu cuenta', // el movimiento del seed del sábado
        'Hoy tienes $5.285.150 y 950,25 USDT. Escribe *metas* para ver cómo vas.',
      ].join('\n'),
    );
  });

  it('C6: el último día del mes el resumen sale solo, una vez, y llega el recordatorio del arriendo', async () => {
    await paso(async () => runPipeline(FRANCISCO_ID, await advanceClock(24))); // dom 29 → lun 30 nov
    await escribe('hola'); // otro mensaje ese día no lo repite
    const chat = await conversacion();
    expect(chat.match(/Tu resumen de la quincena \(16 al 30 nov\)/g)).toHaveLength(2); // el pedido en C6 y el automático
    expect(chat).toContain('Te recuerdo: Arriendo (parte de Francisco) vence mañana (1 dic).');
  });

  it('Reiniciar deja todo listo para grabar otra vez', async () => {
    await paso(resetDemo);
    expect(await escribe('saldo')).toContain('$1.450.000');
    expect(await escribe('sí, adelante')).toMatch(/no tienes/i);
  });
});
