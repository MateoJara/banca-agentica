// /api/chat (H-30): valida el texto, responde con el router y entrega la conversación guardada.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getNotifier, resetNotifier } from '@/lib/agent';
import { balanceCard } from '@/lib/agent/card-builders';

const processInbound = vi.fn();
vi.mock('@/lib/channels/inbound', () => ({ processInbound: (...a: unknown[]) => processInbound(...a) }));

const { GET, POST } = await import('./route');

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
const get = (q = '') => GET(new Request(`http://localhost/api/chat${q}`));

beforeEach(() => {
  resetNotifier();
  processInbound.mockReset();
  processInbound.mockResolvedValue({ reply: 'Tu saldo disponible…', ids: [1, 2] });
});

describe('POST /api/chat', () => {
  it('rechaza cuerpo sin texto, texto vacío, más de 500 letras o JSON roto con 400', async () => {
    for (const body of [{}, { text: '   ' }, { text: 'a'.repeat(501) }, '{roto', { text: 42 }]) {
      const res = await post(body);
      expect(res.status).toBe(400);
    }
    expect(processInbound).not.toHaveBeenCalled();
  });

  it('una factura pegada (varias líneas) puede pasar de 500 letras, hasta el largo máximo de una factura', async () => {
    const factura = `Cuenta de cobro\nConexión Hogar\n${'Detalle del servicio. '.repeat(40)}\nTOTAL A PAGAR: $89.900`;
    expect(factura.length).toBeGreaterThan(500);
    expect((await post({ text: factura })).status).toBe(200);
    expect(processInbound.mock.calls[0][0].text).toContain('\nTOTAL A PAGAR');
    expect((await post({ text: `a\n${'b'.repeat(4000)}` })).status).toBe(400);
  });

  it('un texto válido llega como mensaje web de Francisco y vuelve la respuesta con sus ids', async () => {
    const res = await post({ text: '  saldo ' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reply: 'Tu saldo disponible…', ids: [1, 2] });
    expect(processInbound.mock.calls[0][0]).toMatchObject({ channel: 'web', from: 'francisco', text: 'saldo' });
  });

  it('si la respuesta trae tarjeta, la incluye', async () => {
    const card = balanceCard([{ amount: '1450000.00', currency: 'COLt' }]);
    processInbound.mockResolvedValue({ reply: 'Tu saldo…', ids: [3, 4], card });
    expect((await (await post({ text: 'saldo' })).json()).card).toEqual(card);
  });

  it('si el agente falla → 500 con un mensaje para mostrar, sin detalles internos', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    processInbound.mockRejectedValue(new Error('detalle interno secreto'));
    const res = await post({ text: 'saldo' });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('No pude responder ahora. Intenta de nuevo.');
    expect(JSON.stringify(body)).not.toContain('secreto');
  });
});

describe('GET /api/chat', () => {
  beforeEach(() => {
    const n = getNotifier();
    n.record('francisco', 'francisco', 'saldo');
    n.record('francisco', 'agente', 'Tu saldo disponible…');
    n.record('francisco', 'agente', 'Te propongo…');
  });

  it('sin `after` devuelve toda la conversación y el último id, sin caché', async () => {
    const res = await get();
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { messages, latest } = await res.json();
    expect(messages.map((m: { id: number }) => m.id)).toEqual([1, 2, 3]);
    expect(latest).toBe(3);
  });

  it('con `after` devuelve solo lo nuevo', async () => {
    const { messages, latest } = await (await get('?after=2')).json();
    expect(messages.map((m: { text: string }) => m.text)).toEqual(['Te propongo…']);
    expect(latest).toBe(3);
  });

  it('un `after` que no es número se trata como 0', async () => {
    const { messages } = await (await get('?after=abc')).json();
    expect(messages).toHaveLength(3);
  });

  it('después de Reiniciar, `latest` vuelve a 0 (el chat lo detecta y empieza de nuevo)', async () => {
    resetNotifier();
    expect((await (await get('?after=3')).json()).latest).toBe(0);
  });
});
