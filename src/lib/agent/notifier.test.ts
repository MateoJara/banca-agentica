import { describe, expect, it, vi } from 'vitest';
import { Notifier } from './notifier';

const phoneFor = (u: string) => (u === 'laura' ? 'whatsapp:+573001112233' : undefined);

describe('Notifier', () => {
  it('guarda el aviso para la web y lo manda por WhatsApp', async () => {
    const send = vi.fn(async () => {});
    const n = new Notifier({ whatsapp: { send }, phoneFor, now: () => 't1' });
    expect(await n.notify('laura', 'Tengo una propuesta')).toEqual({ id: 1, whatsapp: 'sent' });
    expect(send).toHaveBeenCalledWith('whatsapp:+573001112233', 'Tengo una propuesta');
    expect(n.list('laura')).toEqual([{ id: 1, text: 'Tengo una propuesta', at: 't1' }]);
  });

  it('sin Twilio el aviso igual queda en la web', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    expect((await n.notify('laura', 'hola')).whatsapp).toBe('skipped');
    expect(n.list('laura')).toHaveLength(1);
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
    expect((await n.notify('laura', 'hola')).whatsapp).toBe('failed');
    expect(n.list('laura')).toHaveLength(1);
  });

  it('list devuelve solo lo nuevo después de un id', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    await n.notify('laura', 'a');
    await n.notify('laura', 'b');
    await n.notify('otro', 'c');
    expect(n.list('laura', 1).map((m) => m.text)).toEqual(['b']);
  });

  it('dump/load conserva la bandeja entre instancias (issue #11)', async () => {
    const a = new Notifier({ whatsapp: null, phoneFor, now: () => 't1' });
    await a.notify('laura', 'propuesta');
    const saved = JSON.parse(JSON.stringify(a.dump())); // como pasa por Supabase

    const b = new Notifier({ whatsapp: null, phoneFor });
    b.load(saved);
    expect(b.list('laura')).toEqual([{ id: 1, text: 'propuesta', at: 't1' }]);
    expect((await b.notify('laura', 'otra')).id).toBe(2); // los ids siguen, no se repiten
  });

  it('load(undefined) es arranque en frío: bandeja vacía', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    await n.notify('laura', 'a');
    n.load(undefined);
    expect(n.list('laura')).toEqual([]);
    expect((await n.notify('laura', 'b')).id).toBe(1);
  });

  it('reset deja la bandeja vacía', async () => {
    const n = new Notifier({ whatsapp: null, phoneFor });
    await n.notify('laura', 'a');
    n.reset();
    expect(n.list('laura')).toEqual([]);
  });
});
