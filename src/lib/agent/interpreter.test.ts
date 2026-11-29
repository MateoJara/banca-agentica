import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, Money } from '@/contratos';
import { interpret } from './interpreter';
import { GeminiClient, llmFromEnv, type LlmClient } from './llm';
import { handleMessage, NO_ENTENDI, type RouterDeps } from './router';

/** IA falsa que devuelve siempre el mismo texto. */
const fakeLlm = (reply: string | Error): LlmClient => ({
  complete: async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  },
});

describe('interpret (H-34)', () => {
  it('frase libre de saldo → balance', async () => {
    expect(await interpret('oye cuánta plata me queda', fakeLlm('{"type":"balance"}'))).toEqual({ type: 'balance' });
  });

  it('can_afford con monto como string decimal', async () => {
    expect(await interpret('quiero unos tenis de 280 lucas, ¿sí puedo?', fakeLlm('{"type":"can_afford","amount":"280000"}'))).toEqual({
      type: 'can_afford',
      amount: { amount: '280000.00', currency: 'COLt' },
    });
  });

  it('"deja siempre 300 mil" → set_cushion', async () => {
    expect(await interpret('deja siempre 300 mil', fakeLlm('{"type":"set_cushion","amount":"300000"}'))).toEqual({
      type: 'set_cushion',
      amount: { amount: '300000.00', currency: 'COLt' },
    });
  });

  it('acepta JSON envuelto en ``` ', async () => {
    expect(await interpret('dale', fakeLlm('```json\n{"type":"answer","option":1}\n```'))).toEqual({ type: 'answer', option: 1 });
  });

  it.each([
    ['monto con puntos de miles', '{"type":"can_afford","amount":"280.000"}'],
    ['monto negativo', '{"type":"can_afford","amount":"-5"}'],
    ['monto número en vez de texto', '{"type":"can_afford","amount":280000}'],
    ['tipo que no existe', '{"type":"send","amount":"50000","contact":"mamá"}'],
    ['opción 4', '{"type":"answer","option":4}'],
    ['texto que no es JSON', 'Claro, te ayudo con eso'],
  ])('rechaza %s (Zod)', async (_, reply) => {
    expect(await interpret('algo', fakeLlm(reply))).toBeNull();
  });

  it('si la IA falla o tarda, devuelve null', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await interpret('algo', fakeLlm(new Error('timeout')))).toBeNull();
  });
});

describe('router + intérprete', () => {
  const saldos: Money[] = [{ amount: '1450000.00', currency: 'COLt' }];
  const base: RouterDeps = { getBalances: async () => saldos, getCushion: async () => '300000' };
  const msg = (text: string): InboundMessage => ({ channel: 'whatsapp', from: 'francisco', text, at: '' });

  it('las regex van primero: no se llama a la IA para "saldo"', async () => {
    const interpretFn = vi.fn();
    await handleMessage(msg('saldo'), { ...base, interpret: interpretFn });
    expect(interpretFn).not.toHaveBeenCalled();
  });

  it('frase libre responde con el comando que entendió la IA', async () => {
    const r = await handleMessage(msg('quiero unos tenis de 280 lucas'), {
      ...base,
      interpret: (t) => interpret(t, fakeLlm('{"type":"can_afford","amount":"280000"}')),
    });
    expect(r).toContain('$870.000 por encima de tu colchón');
  });

  it('IA caída → el respaldo igual entiende la compra con precio ("280 lucas" = 280 mil)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await handleMessage(msg('quiero unos tenis de 280 lucas'), {
      ...base,
      interpret: (t) => interpret(t, fakeLlm(new Error('429'))),
    });
    expect(r).toContain('Después de gastar $280.000');
  });

  it('IA caída y nada conocido → menú con ejemplos', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await handleMessage(msg('asdf qwer'), { ...base, interpret: (t) => interpret(t, fakeLlm(new Error('429'))) });
    expect(r).toBe(NO_ENTENDI);
  });

  it('set_cushion no cambia nada y lo dice', async () => {
    const r = await handleMessage(msg('deja siempre 300 mil'), {
      ...base,
      interpret: (t) => interpret(t, fakeLlm('{"type":"set_cushion","amount":"300000"}')),
    });
    expect(r).toContain('$300.000');
    expect(r).toContain('todavía no lo puedo cambiar');
  });
});

describe('llmFromEnv y GeminiClient', () => {
  it('sin LLM_PROVIDER=gemini o sin llave no hay IA', () => {
    expect(llmFromEnv({ LLM_PROVIDER: 'none', GEMINI_API_KEY: 'x' })).toBeNull();
    expect(llmFromEnv({ LLM_PROVIDER: 'gemini' })).toBeNull();
    expect(llmFromEnv({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'x' })).toBeInstanceOf(GeminiClient);
  });

  it('manda la llave en el encabezado, no en la URL, y lee el texto de la respuesta', async () => {
    const fetchFn = vi.fn(
      async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"type":"menu"}' }] } }] })),
    );
    const out = await new GeminiClient('llave-prueba', 'modelo-x', fetchFn as unknown as typeof fetch).complete({
      system: 's',
      user: 'hola',
      json: true,
    });
    expect(out).toBe('{"type":"menu"}');
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain('llave-prueba');
    expect(url).toContain('models/modelo-x:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('llave-prueba');
  });
});
