import { describe, expect, it } from 'vitest';
import type { InboundMessage, Money } from '@/contratos';
import { formatMoney, handleMessage, MENU, NO_ENTENDI, parseCommand, SIN_EXPLICACION, SIN_PROPUESTA, type RouterDeps } from './router';

const saldosLaura: Money[] = [
  { amount: '1450000.00', currency: 'COLt' },
  { amount: '12.5', currency: 'USDT' },
];
const deps: RouterDeps = { getBalances: async () => saldosLaura };

const msg = (text: string, channel: InboundMessage['channel'] = 'web'): InboundMessage => ({
  channel,
  from: 'laura',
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
  it.each([
    ['1', 1],
    ['2', 2],
    [' 3 ', 3],
    ['opción 2', 2],
  ] as const)('"%s" responde la opción %i', (t, option) => {
    expect(parseCommand(t)).toEqual({ type: 'answer', option });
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

  it('"por qué" sin propuestas lo dice claro', async () => {
    expect(await handleMessage(msg('¿Por qué?'), deps)).toBe(SIN_EXPLICACION);
  });

  it('"por qué" muestra la explicación de la última propuesta', async () => {
    const r = await handleMessage(msg('por qué'), { ...deps, explainLatest: async () => 'Regla: saldo ocioso' });
    expect(r).toBe('Regla: saldo ocioso');
  });

  it('sin saldos responde algo claro', async () => {
    expect(await handleMessage(msg('saldo'), { getBalances: async () => [] })).toMatch(/No encontré saldos/);
  });
});
