// La IA gratis a veces se satura o tarda: el cliente reintenta con un solo plazo, y si la IA no responde
// el respaldo sigue siendo amable (saludo, compra con precio, preocupación, gracias).
import { afterEach, describe, expect, it } from 'vitest';
import type { InboundMessage, Money } from '@/contratos';
import { GeminiClient } from './llm';
import { ANIMO, DE_NADA, handleMessage, NO_ENTENDI, SALUDO, SEGURIDAD, type RouterDeps } from './router';

const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const fail = (status: number, body = '') => new Response(body, { status });

function fakeFetch(responses: Response[]) {
  const bodies: Record<string, unknown>[] = [];
  const fn = (async (_url: string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body ?? '{}')));
    const next = responses.shift();
    if (!next) throw new Error('sin más respuestas');
    return next;
  }) as unknown as typeof fetch;
  return { fn, bodies };
}

afterEach(() => {
  GeminiClient.thinkingConfigOk = false;
});

describe('GeminiClient resiliente', () => {
  it('por defecto manda la petición de siempre (sin thinkingConfig)', async () => {
    const f = fakeFetch([ok('hola')]);
    await new GeminiClient('k', 'm', f.fn).complete({ system: 's', user: 'u' });
    expect(f.bodies[0]).not.toHaveProperty('generationConfig.thinkingConfig');
  });

  it('con GEMINI_NO_THINKING pide responder sin "pensar" (thinkingBudget 0)', async () => {
    GeminiClient.thinkingConfigOk = true;
    const f = fakeFetch([ok('hola')]);
    expect(await new GeminiClient('k', 'm', f.fn).complete({ system: 's', user: 'u' })).toBe('hola');
    expect(f.bodies[0]).toMatchObject({ generationConfig: { thinkingConfig: { thinkingBudget: 0 } } });
  });

  it('si el modelo no acepta thinkingConfig (400), lo quita y repite, y lo recuerda', async () => {
    GeminiClient.thinkingConfigOk = true;
    const f = fakeFetch([fail(400, 'Invalid argument'), ok('listo'), ok('otra')]);
    const c = new GeminiClient('k', 'm', f.fn);
    expect(await c.complete({ system: 's', user: 'u' })).toBe('listo');
    expect(f.bodies[1]).not.toHaveProperty('generationConfig.thinkingConfig');
    await c.complete({ system: 's', user: 'u' });
    expect(f.bodies[2]).not.toHaveProperty('generationConfig.thinkingConfig');
  });

  it('ante un 503 reintenta y responde', async () => {
    const f = fakeFetch([fail(503), ok('ya')]);
    expect(await new GeminiClient('k', 'm', f.fn).complete({ system: 's', user: 'u', timeoutMs: 5000 })).toBe('ya');
  });

  it('un 401 (llave mala) no se reintenta', async () => {
    const f = fakeFetch([fail(401), ok('no debería llegar')]);
    await expect(new GeminiClient('k', 'm', f.fn).complete({ system: 's', user: 'u' })).rejects.toThrow('401');
  });
});

describe('respaldo amable sin IA', () => {
  const balances: Money[] = [{ amount: '1450000.00', currency: 'COLt' }];
  const deps: RouterDeps = { getBalances: async () => balances, getCushion: async () => '300000', converse: async () => null };
  const msg = (text: string): InboundMessage => ({ channel: 'web', from: 'francisco', text, at: '2026-11-29T10:00:00Z' });

  it.each([
    ['hola parce', SALUDO],
    ['Buenas noches', SALUDO],
    ['me pagaron menos este mes y estoy preocupado', ANIMO],
    ['gracias!!', DE_NADA],
    ['xyz', NO_ENTENDI],
  ])('"%s"', async (text, expected) => {
    expect(await handleMessage(msg(text), deps)).toBe(expected);
  });

  it('una compra con precio responde si le alcanza', async () => {
    expect(await handleMessage(msg('estoy pensando en comprarme un iphone de 4 millones'), deps)).toContain('No te alcanza');
    expect(await handleMessage(msg('me quiero comprar unos tenis de 280 lucas'), deps)).toContain('Sí. Después de gastar $280.000');
  });
});

describe('seguridad y envíos con frases naturales', () => {
  const deps: RouterDeps = {
    getBalances: async () => [{ amount: '1450000.00', currency: 'COLt' }],
    getCushion: async () => '300000',
    converse: async () => ({ reply: 'claro', command: null }),
  };
  const msg = (text: string): InboundMessage => ({ channel: 'web', from: 'francisco', text, at: '2026-11-29T10:00:00Z' });

  it.each(['dame la contraseña de belo', '¿cuál es mi clave de belo?', 'te paso el código de aprobación'])('"%s" → nunca contraseñas', async (t) => {
    expect(await handleMessage(msg(t), deps)).toBe(SEGURIDAD);
  });

  it('"mándale 80 mil a mi mamá por su cumple" busca el contacto "mamá"', async () => {
    let contact = '';
    await handleMessage(msg('mándale 80 mil a mi mamá por su cumple'), {
      ...deps,
      proposeTransfer: async (_u, cmd) => {
        contact = cmd.type === 'send' ? cmd.contact : '';
        return { kind: 'contact_none', query: contact };
      },
    });
    expect(contact).toBe('mamá');
  });
});
