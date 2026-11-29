import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, Money, Proposal } from '@/contratos';
import { handleMessage, parseCommand, type RouterDeps } from './router';
import { DIVIDIR_SIN_PAGADOR, ENVIO_EN_DOLARES, isUsdSend, parseTransfer, transferText, type TransferResult } from './transfers';

const cop = (amount: string): Money => ({ amount, currency: 'COLt' });

describe('parseTransfer / parseCommand (H-36, issue #15)', () => {
  it.each([
    ['mándale 50 mil a mamá', '50000.00', 'mamá'],
    ['Mandale 50.000 a @sofi', '50000.00', '@sofi'],
    ['envíale 120 mil a Juan Pablo', '120000.00', 'Juan Pablo'],
    ['pásale 20k a @mama!', '20000.00', '@mama'],
    ['transfiérele un millón a papá', '1000000.00', 'papá'],
  ])('"%s" → send %s a %s', (text, amount, contact) => {
    expect(parseCommand(text)).toEqual({ type: 'send', amount: cop(amount), contact });
  });

  it.each([
    ['divide 180 mil entre 4, pagó @sofi', '180000.00', 4, '@sofi'],
    ['dividir 90.000 entre 3 personas y lo pagó Sofi', '90000.00', 3, 'Sofi'],
    ['Divide 1,2 millones entre 6; pagó @juan.', '1200000.00', 6, '@juan'],
  ])('"%s" → split %s entre %i, pagó %s', (text, total, people, payer) => {
    expect(parseCommand(text)).toEqual({ type: 'split', total: cop(total), people, payer });
  });

  it.each(['mándale a mamá', 'divide la cuenta', 'divide 180 mil entre 1, pagó @sofi', 'mamá me mandó 50 mil'])(
    '"%s" no es un envío',
    (text) => {
      expect(parseTransfer(text)).toBeNull();
    },
  );

  it('dividir sin decir quién pagó lo pregunta', () => {
    expect(parseTransfer('divide 180 mil entre 4')).toBe('split_no_payer');
  });
});

describe('respuestas', () => {
  const deps: RouterDeps = { getBalances: async () => [], getCushion: async () => '300000' };
  const msg = (text: string): InboundMessage => ({ channel: 'whatsapp', from: 'francisco', text, at: '' });

  it('sin proposeTransfer (P2) dice lo que entendió y que no movió nada', async () => {
    const r = await handleMessage(msg('mándale 50 mil a mamá'), deps);
    expect(r).toContain('mandarle $50.000 a mamá');
    expect(r).toContain('no moví nada');
  });

  it('dividir sin pagador pregunta quién pagó', async () => {
    expect(await handleMessage(msg('divide 180 mil entre 4'), deps)).toBe(DIVIDIR_SIN_PAGADOR);
  });

  it('con proposeTransfer le pasa el comando tal cual al orquestador', async () => {
    const proposeTransfer = vi.fn(async () => ({ kind: 'insufficient' as const }));
    const r = await handleMessage(msg('divide 180 mil entre 4, pagó @sofi'), { ...deps, proposeTransfer });
    expect(proposeTransfer).toHaveBeenCalledWith('francisco', {
      type: 'split',
      total: cop('180000.00'),
      people: 4,
      payer: '@sofi',
    });
    expect(r).toContain('No te alcanza');
  });

  it('propuesta de envío: monto, destino, "pedido tuyo" y opciones', () => {
    const proposal: Proposal = {
      id: 'p1',
      userId: 'francisco',
      ruleType: 'manual_transfer', // contrato #14
      action: 'transfer_belotag',
      amount: cop('45000.00'),
      to: { belotag: '@sofi' },
      inputs: {},
      calculation: '180.000 ÷ 4 = 45.000',
      balanceAfter: cop('1405000.00'),
      idemKey: 'k',
      status: 'proposed',
      expiresAt: '',
    };
    const r = transferText({ kind: 'proposed', proposal });
    expect(r).toContain('enviar $45.000 a @sofi (regla: pedido tuyo)');
    expect(r).toContain('*sí, adelante*');
    expect(r).not.toContain('dólares');
  });

  it.each([
    [{ kind: 'contact_none', query: 'papá' } as const, 'No encontré a «papá»'],
    [
      {
        kind: 'contact_ambiguous',
        options: [
          { name: 'Sofi', belotag: '@sofi' },
          { name: 'Sofía', belotag: '@sofia-r' },
        ],
      } as const,
      '¿A cuál? Sofi (@sofi) o Sofía (@sofia-r)',
    ],
    [{ kind: 'duplicate' } as const, 'Ya te propuse ese mismo envío'],
    [{ kind: 'capped', room: '20000.00' } as const, 'pasaría tus topes. Hoy te quedan $20.000 disponibles. No moví nada.'],
    [{ kind: 'invalid', reason: 'Se divide entre 2 y 20 personas' } as const, 'Se divide entre 2 y 20 personas. No moví nada.'],
  ])('%o tiene su texto', (result, text) => {
    expect(transferText(result as TransferResult)).toContain(text);
  });
});

describe('envíos en dólares', () => {
  it.each(['envíale 20 dólares a mamá', 'mándale 50 usd a @sofi', 'pásale 10 dolares a papá'])('"%s" no se lee como pesos', (text) => {
    expect(isUsdSend(text)).toBe(true);
    expect(parseTransfer(text)).toBeNull();
    expect(parseCommand(text)).toEqual({ type: 'unknown' });
  });
  it('"mándale 50 mil a mamá" sigue siendo un envío en pesos', () => {
    expect(isUsdSend('mándale 50 mil a mamá')).toBe(false);
  });
  it('el chat responde que los envíos van en pesos, sin llamar a la IA ni proponer nada', async () => {
    const converse = vi.fn();
    const proposeTransfer = vi.fn();
    const deps = { converse, proposeTransfer } as unknown as RouterDeps;
    const msg = { from: 'u1', text: 'envíale 20 dólares a mamá', channel: 'web' } as InboundMessage;
    expect(await handleMessage(msg, deps)).toBe(ENVIO_EN_DOLARES);
    expect(converse).not.toHaveBeenCalled();
    expect(proposeTransfer).not.toHaveBeenCalled();
  });
});
