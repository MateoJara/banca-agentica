import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, WatchEvent } from '@/contratos';
import { processInbound, type InboundDeps } from './inbound';

const msg: InboundMessage = { channel: 'whatsapp', from: 'laura', text: 'saldo', at: '' };
const idle: WatchEvent = { kind: 'idle_balance', available: { amount: '1371400.00', currency: 'COLt' }, idleSince: '' };

describe('processInbound', () => {
  it('corre el vigía, pasa los eventos al pipeline y luego responde', async () => {
    const order: string[] = [];
    const deps: InboundDeps = {
      watch: async () => (order.push('watch'), [idle]),
      pipeline: async (_u, events) => (order.push(`pipeline:${events.length}`), undefined),
      reply: async () => (order.push('reply'), 'Tu saldo…'),
    };
    expect(await processInbound(msg, deps)).toBe('Tu saldo…');
    expect(order).toEqual(['watch', 'pipeline:1', 'reply']);
  });

  it('sin eventos no llama al pipeline', async () => {
    const pipeline = vi.fn();
    await processInbound(msg, { watch: async () => [], pipeline, reply: async () => 'ok' });
    expect(pipeline).not.toHaveBeenCalled();
  });

  it('si el vigía o el pipeline fallan, igual responde', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await processInbound(msg, {
      watch: async () => [idle],
      pipeline: async () => {
        throw new Error('Belo caído');
      },
      reply: async () => 'Tu saldo…',
    });
    expect(r).toBe('Tu saldo…');
  });
});
