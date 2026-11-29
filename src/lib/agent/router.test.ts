import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, Money } from '@/contratos';
import {
  ALCANZA_SIN_MONTO,
  AYUDA,
  formatMoney,
  handleMessage,
  MENU,
  NO_ENTENDI,
  parseCommand,
  SIN_EXPLICACION,
  SIN_PROPUESTA,
  type RouterDeps,
} from './router';

// H-33, escenarios del documento maestro: saldo 1.450.000 COP y colchón 300.000 COP
describe('¿me alcanza? (H-33)', () => {
  it.each([
    ['¿me alcanza para unos tenis de 280 mil?', '280000.00'],
    ['me alcanzan 1,3 millones?', '1300000.00'],
    ['¿puedo gastar 50.000?', '50000.00'],
    ['¿tengo para un millón?', '1000000.00'],
  ])('"%s" pregunta por %s', (t, amount) => {
    expect(parseCommand(t)).toEqual({ type: 'can_afford', amount: { amount, currency: 'COLt' } });
  });

  it('tenis de 280 mil: Sí, quedan 870.000 sobre el colchón', async () => {
    const r = await handleMessage(msg('¿me alcanza para unos tenis de 280 mil?'), deps);
    expect(r).toMatch(/^Sí\./);
    expect(r).toContain('$870.000 por encima de tu colchón de $300.000');
  });

  it('1.300.000: No, y cuánto falta para no tocar el colchón', async () => {
    const r = await handleMessage(msg('¿me alcanza para 1.300.000?'), deps);
    expect(r).toMatch(/^No/);
    expect(r).toContain('Te faltarían $150.000 para no bajar de $300.000');
  });

  it('justo en el colchón todavía alcanza', async () => {
    expect(await handleMessage(msg('¿me alcanza para 1.150.000?'), deps)).toContain('te quedan $0 por encima');
  });

  it('más que todo el saldo: no alcanza ni tocando el colchón', async () => {
    const r = await handleMessage(msg('¿me alcanza para 2 millones?'), deps);
    expect(r).toContain('No te alcanza');
    expect(r).toContain('te faltarían $550.000');
  });

  it('sin monto pregunta por cuánto', async () => {
    expect(await handleMessage(msg('¿me alcanza?'), deps)).toBe(ALCANZA_SIN_MONTO);
  });

  it('web y WhatsApp responden igual', async () => {
    const t = '¿me alcanza para unos tenis de 280 mil?';
    expect(await handleMessage(msg(t, 'whatsapp'), deps)).toBe(await handleMessage(msg(t, 'web'), deps));
  });
});

const saldosFrancisco: Money[] = [
  { amount: '1450000.00', currency: 'COLt' },
  { amount: '12.5', currency: 'USDT' },
];
const deps: RouterDeps = { getBalances: async () => saldosFrancisco, getCushion: async () => '300000' };

const msg = (text: string, channel: InboundMessage['channel'] = 'web'): InboundMessage => ({
  channel,
  from: 'francisco',
  text,
  at: '2026-11-28T15:00:00-05:00',
});

describe('parseCommand', () => {
  it.each(['saldo', 'Saldo', ' SALDO ', 'mi saldo', '¿cuánto tengo?', 'saldo?'])('"%s" es saldo', (t) => {
    expect(parseCommand(t)).toEqual({ type: 'balance' });
  });
  it.each(['menú', 'menu', 'Hola'])('"%s" es menú', (t) => {
    expect(parseCommand(t)).toEqual({ type: 'menu' });
  });
  it.each(['por qué', '¿Por qué?', 'porque', 'explícame', 'por qué me lo propones'])('"%s" es por qué', (t) => {
    expect(parseCommand(t)).toEqual({ type: 'why' });
  });
  it('"ayuda" es ayuda', () => {
    expect(parseCommand('Ayuda')).toEqual({ type: 'help' });
  });
  // Wilson preguntó esto por WhatsApp y la IA dijo que no podía enviar ni pagar: ahora es la lista fija
  it.each(['¿Qué puedes hacer?', 'que sabes hacer', '¿Qué más puedes hacer por mí?', 'Quién eres?', 'qué puedo hacer contigo'])(
    '"%s" es ayuda, sin IA',
    (t) => {
      expect(parseCommand(t)).toEqual({ type: 'help' });
    },
  );
  it('la ayuda dice que es Belita y que sabe enviar, pagar y dividir', () => {
    expect(AYUDA).toContain('Soy Belita');
    expect(AYUDA).toMatch(/mándale 50 mil a mamá/);
    expect(AYUDA).toMatch(/págale 80 mil a @tienda/);
    expect(AYUDA).toMatch(/divide 180 mil entre 4/);
  });
  it('"págale 80 mil a @tienda" es un envío por belotag', () => {
    expect(parseCommand('Págale 80 mil a @tienda')).toEqual({ type: 'send', amount: { amount: '80000.00', currency: 'COLt' }, contact: '@tienda' });
  });
  it.each([
    ['1', 1],
    ['2', 2],
    [' 3 ', 3],
    ['opción 2', 2],
  ] as const)('"%s" responde la opción %i', (t, option) => {
    expect(parseCommand(t)).toEqual({ type: 'answer', option });
  });
  it.each([
    ['Sí, adelante', 1],
    ['sí', 1],
    ['Dale', 1],
    ['¡Hágale!', 1],
    ['de una', 1],
    ['sí, por favor', 1],
    ['listo, hazlo', 1],
    ['después', 2],
    ['ahora no', 2],
    ['más tarde, gracias', 2],
    ['No, gracias', 3],
    ['mejor no', 3],
    ['no', 3],
  ] as const)('"%s" en palabras responde la opción %i', (t, option) => {
    expect(parseCommand(t)).toEqual({ type: 'answer', option });
  });
  it.each(['sí, pero mejor la mitad', 'no sé', 'dale 50 mil a mamá'])('"%s" no aprueba ni rechaza nada', (t) => {
    expect(parseCommand(t)).not.toMatchObject({ type: 'answer' });
  });
  it.each(['asdf', '4', '', 'saldo de mi mamá'])('"%s" no se entiende', (t) => {
    expect(parseCommand(t)).toEqual({ type: 'unknown' });
  });
  it('mensaje sin texto (solo imagen) no se entiende', () => {
    expect(parseCommand(undefined)).toEqual({ type: 'unknown' });
  });
});

describe('formatMoney', () => {
  it('pesos con puntos de miles y sin decimales', () => {
    expect(formatMoney({ amount: '1450000.00', currency: 'COLt' })).toBe('$1.450.000');
    expect(formatMoney({ amount: '300000', currency: 'COLt' })).toBe('$300.000');
    expect(formatMoney({ amount: '0.00', currency: 'COLt' })).toBe('$0');
  });
  it('USDT con dos decimales y coma', () => {
    expect(formatMoney({ amount: '12.5', currency: 'USDT' })).toBe('12,50 USDT');
    expect(formatMoney({ amount: '1234.567891', currency: 'USDT' })).toBe('1.234,56 USDT');
  });
});

describe('handleMessage', () => {
  it('"saldo" responde con los saldos del mock', async () => {
    const r = await handleMessage(msg('saldo'), deps);
    expect(r).toContain('$1.450.000');
    expect(r).toContain('12,50 USDT');
  });

  it('web y WhatsApp reciben el mismo texto (H-30)', async () => {
    for (const t of ['saldo', 'menú', 'ayuda', 'asdf', '1']) {
      expect(await handleMessage(msg(t, 'whatsapp'), deps)).toBe(await handleMessage(msg(t, 'web'), deps));
    }
  });

  it('"asdf" recibe la lista corta de comandos', async () => {
    expect(await handleMessage(msg('asdf'), deps)).toBe(NO_ENTENDI);
    expect(NO_ENTENDI).toContain(MENU);
  });

  it('"1" sin orquestador avisa que no hay propuesta', async () => {
    expect(await handleMessage(msg('1'), deps)).toBe(SIN_PROPUESTA);
  });

  it('"2" se pasa al orquestador cuando existe', async () => {
    const r = await handleMessage(msg('2'), { ...deps, answerProposal: async (_u, o) => `opción ${o}` });
    expect(r).toBe('opción 2');
  });

  it('"metas" muestra el avance de cada meta', async () => {
    const r = await handleMessage(msg('mis metas'), {
      ...deps,
      getGoals: async () => [{ id: 'g1', name: 'Viaje', saved: '930000.00', target: '3000000.00', percent: 31, currency: 'COLt' }],
    });
    expect(r).toBe('Tus metas:\n• Viaje: $930.000 de $3.000.000 (31%)');
  });

  it('"metas" sin metas lo dice', async () => {
    expect(await handleMessage(msg('metas'), deps)).toBe('Todavía no tienes metas. Puedes crearlas desde el panel.');
  });

  it('"deja siempre…" guarda el colchón cuando hay setCushion (H-71)', async () => {
    const setCushion = vi.fn(async () => 'Listo: tu colchón ahora es $500.000.');
    const r = await handleMessage(msg('deja siempre 500 mil'), {
      ...deps,
      setCushion,
      interpret: async () => ({ type: 'set_cushion', amount: { amount: '500000', currency: 'COLt' } }),
    });
    expect(setCushion).toHaveBeenCalledWith('francisco', { amount: '500000', currency: 'COLt' });
    expect(r).toBe('Listo: tu colchón ahora es $500.000.');
  });

  it('"por qué" sin propuestas lo dice claro', async () => {
    expect(await handleMessage(msg('¿Por qué?'), deps)).toBe(SIN_EXPLICACION);
  });

  it('"por qué" muestra la explicación de la última propuesta', async () => {
    const r = await handleMessage(msg('por qué'), { ...deps, explainLatest: async () => 'Regla: saldo ocioso' });
    expect(r).toBe('Regla: saldo ocioso');
  });

  it('sin saldos responde algo claro', async () => {
    expect(await handleMessage(msg('saldo'), { ...deps, getBalances: async () => [] })).toMatch(/No encontré saldos/);
  });
});
