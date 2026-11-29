// Tarjetas del chat web: el texto no cambia (es el de WhatsApp) y la tarjeta lleva los mismos datos.
import { describe, expect, it } from 'vitest';
import type { InboundMessage, Operation, Proposal } from '@/contratos';
import { processInbound, type InboundDeps } from '@/lib/channels/inbound';
import { approvalCard, balanceCard, proposalCard, proposalTitle, reminderCard } from './card-builders';
import { setReplyCard, withReplyCard } from './card-slot';
import { handleMessage, rulesText, type RouterDeps } from './router';
import type { ChatCard } from './cards';

const proposal: Proposal = {
  id: 'prop-001',
  userId: 'francisco',
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '525000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: { balance: '1450000.00', cushion: '400000.00', elapsedHours: '4.5' },
  calculation: '1.450.000 - 400.000 = 1.050.000 × 50% = 525.000',
  balanceAfter: { amount: '925000.00', currency: 'COLt' },
  idemKey: 'k',
  status: 'proposed',
  expiresAt: '2026-11-28T13:15:00-05:00',
};

describe('proposalCard', () => {
  it('copia monto, saldo final y vencimiento, y quita la pregunta final del texto', () => {
    const card = proposalCard(proposal, { COLt: '0.14', USDT: '0.10' });
    expect(card).toMatchObject({
      kind: 'proposal',
      id: 'prop-001',
      title: 'Ahorro por saldo ocioso',
      amount: proposal.amount,
      toCurrency: 'USDT',
      balanceAfter: proposal.balanceAfter,
      expiresAt: proposal.expiresAt,
      rates: { colt: '0.14', usdt: '0.10' },
    });
    if (card.kind !== 'proposal') throw new Error();
    expect(card.lines.some((l) => l.includes('¿Lo hago?'))).toBe(false);
    expect(card.lines[0]).toContain('4,5 h quieto');
  });
  it('un envío por belotag se titula Envío y lleva el belotag', () => {
    const send = { ...proposal, ruleType: 'manual_transfer' as const, action: 'transfer_belotag' as const, to: { belotag: '@mama-francisco' } };
    expect(proposalTitle(send)).toBe('Envío por belotag');
    expect(proposalCard(send)).toMatchObject({ belotag: '@mama-francisco' });
  });
});

describe('otras tarjetas', () => {
  it('aprobación: destino y link', () => {
    const op = { beloRef: 'op-1', approvalUrl: '/aprobar/op-1' } as Pick<Operation, 'beloRef' | 'approvalUrl'>;
    expect(approvalCard(proposal, op)).toEqual({
      kind: 'approval',
      beloRef: 'op-1',
      href: '/aprobar/op-1',
      amount: proposal.amount,
      destination: 'Ahorro en dólares digitales (USDT)',
      expiresAt: proposal.expiresAt,
    });
  });
  it('aviso de vencimiento', () => {
    expect(reminderCard(proposal, 5)).toMatchObject({ kind: 'reminder', minutesLeft: 5 });
  });
  it('resumen: sin colchón en cero ni meta si no hay', () => {
    const card = balanceCard([{ amount: '1450000.00', currency: 'COLt' }], '0');
    expect(card).toEqual({ kind: 'balance', balances: [{ amount: '1450000.00', currency: 'COLt' }] });
  });
});

describe('card-slot', () => {
  it('devuelve la tarjeta que se dejó dentro, y nada si no hubo', async () => {
    const card = reminderCard(proposal, 3);
    expect(await withReplyCard(async () => (setReplyCard(card), 'x'))).toEqual({ result: 'x', card });
    expect((await withReplyCard(async () => 'y')).card).toBeUndefined();
  });
  it('dos respuestas al mismo tiempo no mezclan sus tarjetas', async () => {
    const a = reminderCard(proposal, 1);
    const b = reminderCard(proposal, 2);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const [ra, rb] = await Promise.all([
      withReplyCard(async () => (await wait(10), setReplyCard(a), 'a')),
      withReplyCard(async () => (setReplyCard(b), await wait(20), 'b')),
    ]);
    expect([ra.card, rb.card]).toEqual([a, b]);
  });
  it('fuera de withReplyCard no hace nada ni falla', () => {
    expect(() => setReplyCard(reminderCard(proposal, 1))).not.toThrow();
  });
});

describe('processInbound con tarjeta', () => {
  const msg: InboundMessage = { channel: 'web', from: 'francisco', text: 'saldo', at: '' };
  it('la tarjeta que deja el router se guarda con la respuesta y sale en el resultado', async () => {
    const card = balanceCard([{ amount: '1450000.00', currency: 'COLt' }]);
    const saved: { text: string; card?: ChatCard }[] = [];
    const deps: InboundDeps = {
      watch: async () => [],
      pipeline: async () => undefined,
      reply: async () => (setReplyCard(card), 'Tu saldo disponible…'),
      record: (_u, _from, text, c) => saved.push({ text, card: c }),
    };
    const r = await processInbound(msg, deps);
    expect(r).toMatchObject({ reply: 'Tu saldo disponible…', card });
    expect(saved[1]).toEqual({ text: 'Tu saldo disponible…', card });
    expect(saved[0].card).toBeUndefined();
  });
});

describe('comando reglas', () => {
  const lines = [
    'Cuando te llega un pago en dólares: apartar 15% para impuestos y 20% para tu ahorro.',
    'Cuando el dólar está 3% o más sobre el promedio del mes: cambiar el 50% de tus dólares libres.',
  ];
  it('lista lo que el agente propone hoy y apunta a /reglas', () => {
    const t = rulesText(lines);
    expect(t).toContain('• Cuando te llega un pago en dólares');
    expect(t).toContain('• Cuando el dólar está 3%');
    expect(t).toContain('/reglas');
  });
  it('sin frases lo dice', () => {
    expect(rulesText([])).toContain('Ninguna regla propone nada');
  });
  it('"reglas" y "ver reglas" las piden por el router', async () => {
    const deps: RouterDeps = { getBalances: async () => [], getCushion: async () => '0', getRulesSummary: async () => lines };
    for (const text of ['reglas', 'Ver reglas', 'mis reglas activas']) {
      expect(await handleMessage({ channel: 'web', from: 'francisco', text, at: '' }, deps)).toContain('Esto es lo que te propongo hoy');
    }
  });
  it('el saldo deja una tarjeta de resumen con colchón y meta', async () => {
    let card: ChatCard | undefined;
    const deps: RouterDeps = {
      getBalances: async () => [{ amount: '1450000.00', currency: 'COLt' }],
      getCushion: async () => '300000',
      getGoals: async () => [{ id: 'g', name: 'Viaje', saved: '930000.00', target: '3000000.00', percent: 31, currency: 'COLt' }],
      card: (c) => (card = c),
    };
    const text = await handleMessage({ channel: 'web', from: 'francisco', text: 'saldo', at: '' }, deps);
    expect(text).toContain('$1.450.000');
    expect(card).toMatchObject({ kind: 'balance', cushion: '300000', goal: { name: 'Viaje', percent: 31 } });
  });
});

describe('tarjeta de saldo con meta en dólares', () => {
  it('lleva la moneda de la meta para no mostrar dólares con signo de pesos', () => {
    const card = balanceCard([{ amount: '1450000.00', currency: 'COLt' }], '300000', {
      id: 'env-ahorro', name: 'Ahorro', saved: '460.00', target: '5000.00', percent: 9, currency: 'USDT',
    });
    expect(card.kind === 'balance' && card.goal?.currency).toBe('USDT');
  });
});
