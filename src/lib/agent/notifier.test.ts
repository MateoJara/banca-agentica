import { describe, expect, it, vi } from 'vitest';
import { WhatsAppCloudSender } from '@/lib/channels/whatsapp-cloud';
import { WhatsAppSender } from '@/lib/channels/whatsapp-sender';
import { Notifier, whatsappFromEnv } from './notifier';

const phoneFor = (u: string) => (u === 'francisco' ? 'whatsapp:+573001112233' : undefined);

describe('whatsappFromEnv', () => {
  const meta = { META_WA_TOKEN: 't', META_WA_PHONE_NUMBER_ID: 'p', META_APP_SECRET: 's', META_WEBHOOK_VERIFY_TOKEN: 'v' };
  const twilio = { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_WHATSAPP_FROM: 'whatsapp:+1' };
  it('WHATSAPP_PROVIDER=meta usa la Cloud API de Meta', () => {
    expect(whatsappFromEnv({ WHATSAPP_PROVIDER: 'meta', ...meta, ...twilio })).toBeInstanceOf(WhatsAppCloudSender);
  });
  it('por defecto usa Twilio', () => {
    expect(whatsappFromEnv({ ...meta, ...twilio })).toBeInstanceOf(WhatsAppSender);
  });
  it('sin configuración no hay WhatsApp', () => {
    expect(whatsappFromEnv({ WHATSAPP_PROVIDER: 'meta' })).toBeNull();
    expect(whatsappFromEnv({})).toBeNull();
  });
});

describe('Notifier', () => {
  it('guarda el aviso para la web y lo manda por WhatsApp', async () => {
    const send = vi.fn(async () => {});
    const n = new Notifier({ whatsapp: { send }, phoneFor, now: () => 't1' });
    expect(await n.notify('francisco', 'Tengo una propuesta')).toEqual({ id: 1, whatsapp: 'sent' });
    expect(send).toHaveBeenCalledWith('whatsapp:+573001112233', 'Tengo una propuesta');
    expect(n.list('francisco')).toEqual([{ id: 1, text: 'Tengo una propuesta', at: 't1', from: 'agente' }]);
  });

  it('sin Twilio el aviso igual queda en la web', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    expect((await n.notify('francisco', 'hola')).whatsapp).toBe('skipped');
    expect(n.list('francisco')).toHaveLength(1);
  });

  it('si WhatsApp falla, no lanza error y el aviso queda en la web', async () => {
    const n = new Notifier({
      whatsapp: {
        send: async () => {
          throw new Error('fuera de la ventana de 24 h');
        },
      },
      phoneFor,
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await n.notify('francisco', 'hola')).whatsapp).toBe('failed');
    expect(n.list('francisco')).toHaveLength(1);
  });

  it('list devuelve solo lo nuevo después de un id', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    await n.notify('francisco', 'a');
    await n.notify('francisco', 'b');
    await n.notify('otro', 'c');
    expect(n.list('francisco', 1).map((m) => m.text)).toEqual(['b']);
  });

  it('dump/load conserva la bandeja entre instancias (issue #11)', async () => {
    const a = new Notifier({ whatsapp: null, phoneFor, now: () => 't1' });
    await a.notify('francisco', 'propuesta');
    const saved = JSON.parse(JSON.stringify(a.dump())); // como pasa por Supabase

    const b = new Notifier({ whatsapp: null, phoneFor });
    b.load(saved);
    expect(b.list('francisco')).toEqual([{ id: 1, text: 'propuesta', at: 't1', from: 'agente' }]);
    expect((await b.notify('francisco', 'otra')).id).toBe(2); // los ids siguen, no se repiten
  });

  it('record guarda la conversación sin mandar WhatsApp (#16)', async () => {
    const send = vi.fn(async () => {});
    const n = new Notifier({ whatsapp: { send }, phoneFor, now: () => 't' });
    n.record('francisco', 'francisco', 'saldo');
    n.record('francisco', 'agente', 'Tu saldo…');
    expect(send).not.toHaveBeenCalled();
    expect(n.list('francisco').map((m) => [m.from, m.text])).toEqual([
      ['francisco', 'saldo'],
      ['agente', 'Tu saldo…'],
    ]);
  });

  it('guarda solo los últimos 100 mensajes', () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    for (let i = 1; i <= 105; i++) n.record('francisco', 'francisco', `m${i}`);
    const list = n.list('francisco');
    expect(list).toHaveLength(100);
    expect(list[0].text).toBe('m6');
  });

  it('un estado guardado antes del #16 (sin from) se lee como avisos del agente', () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    n.load({ lastId: 1, outbox: { francisco: [{ id: 1, text: 'viejo', at: 't' }] } });
    expect(n.list('francisco')[0].from).toBe('agente');
  });

  it('load(undefined) es arranque en frío: bandeja vacía', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    await n.notify('francisco', 'a');
    n.load(undefined);
    expect(n.list('francisco')).toEqual([]);
    expect((await n.notify('francisco', 'b')).id).toBe(1);
  });

  it('reset deja la bandeja vacía', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    await n.notify('francisco', 'a');
    n.reset();
    expect(n.list('francisco')).toEqual([]);
  });
});
