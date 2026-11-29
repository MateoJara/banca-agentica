import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, WatchEvent } from '@/contratos';
import { processInbound, type InboundDeps } from './inbound';

const msg: InboundMessage = { channel: 'whatsapp', from: 'francisco', text: 'saldo', at: '' };
const idle: WatchEvent = { kind: 'idle_balance', available: { amount: '1371400.00', currency: 'COLt' }, idleSince: '' };

/** Conversación en memoria para ver qué se guarda. */
function fakeRecord() {
  const saved: { from: string; text: string }[] = [];
  return { saved, record: (_u: string, from: 'francisco' | 'agente', text: string) => saved.push({ from, text }) };
}

describe('processInbound', () => {
  it('guarda el mensaje, corre vigía y pipeline, responde y guarda la respuesta', async () => {
    const order: string[] = [];
    const conv = fakeRecord();
    const deps: InboundDeps = {
      watch: async () => (order.push('watch'), [idle]),
      pipeline: async (_u, events) => (order.push(`pipeline:${events.length}`), undefined),
      reply: async () => (order.push('reply'), 'Tu saldo…'),
      record: (u, from, text) => (order.push(`record:${from}`), conv.record(u, from, text)),
    };
    const r = await processInbound(msg, deps);
    expect(r).toEqual({ reply: 'Tu saldo…', ids: [1, 2] });
    expect(order).toEqual(['record:francisco', 'watch', 'pipeline:1', 'reply', 'record:agente']);
    expect(conv.saved).toEqual([
      { from: 'francisco', text: 'saldo' },
      { from: 'agente', text: 'Tu saldo…' },
    ]);
  });

  it('sin eventos igual corre el pipeline (vencimientos y recordatorios de pago)', async () => {
    const pipeline = vi.fn();
    await processInbound(msg, { watch: async () => [], pipeline, reply: async () => 'ok', record: fakeRecord().record });
    expect(pipeline).toHaveBeenCalledWith('francisco', []);
  });

  it('si el vigía o el pipeline fallan, igual responde', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await processInbound(msg, {
      watch: async () => [idle],
      pipeline: async () => {
        throw new Error('Belo caído');
      },
      reply: async () => 'Tu saldo…',
      record: fakeRecord().record,
    });
    expect(r.reply).toBe('Tu saldo…');
  });

  it('una imagen sin texto queda en la conversación como [imagen]', async () => {
    const conv = fakeRecord();
    await processInbound(
      { ...msg, text: undefined, mediaUrl: 'https://api.twilio.com/m/1' },
      { watch: async () => [], pipeline: vi.fn(), reply: async () => 'ok', record: conv.record },
    );
    expect(conv.saved[0]).toEqual({ from: 'francisco', text: '[imagen]' });
  });
});
