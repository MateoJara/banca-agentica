// Webhook de la WhatsApp Cloud API de Meta: verificación GET, firma X-Hub-Signature-256 y sin duplicados.
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const processInbound = vi.fn();
vi.mock('@/lib/channels/inbound', () => ({ processInbound: (...a: unknown[]) => processInbound(...a) }));

// after() de Next corre después de responder; aquí se guarda y se espera a mano
const pending: Promise<unknown>[] = [];
vi.mock('next/server', () => ({ after: (fn: () => Promise<unknown>) => void pending.push(fn()) }));

const { GET, POST } = await import('./route');

const SECRET = 'secreto-de-la-app';
const FRANCISCO = '573001112233';
let seq = 0;
const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));

const sign = (raw: string, secret = SECRET) => 'sha256=' + createHmac('sha256', secret).update(raw, 'utf8').digest('hex');

function payload(from: string, text: string, id = `wamid.${++seq}`) {
  return {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ value: { messages: [{ id, from, type: 'text', text: { body: text } }] } }] }],
  };
}

function post(body: unknown, signature?: string | null) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const sig = signature === undefined ? sign(raw) : signature;
  return new Request('https://demo.example/api/whatsapp-meta', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(sig ? { 'x-hub-signature-256': sig } : {}) },
    body: raw,
  });
}

async function settle() {
  await Promise.all(pending.splice(0));
}

beforeEach(() => {
  vi.stubEnv('META_WA_TOKEN', 'token');
  vi.stubEnv('META_WA_PHONE_NUMBER_ID', '1234');
  vi.stubEnv('META_APP_SECRET', SECRET);
  vi.stubEnv('META_WEBHOOK_VERIFY_TOKEN', 'verifica');
  vi.stubEnv('FRANCISCO_PHONE', `+${FRANCISCO}`);
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockClear();
  processInbound.mockReset();
  processInbound.mockResolvedValue({ reply: 'Tu saldo disponible…', ids: [1, 2] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/whatsapp-meta (verificación del panel de Meta)', () => {
  const get = (q: string) => GET(new Request(`https://demo.example/api/whatsapp-meta?${q}`));
  it('con el token correcto devuelve hub.challenge', async () => {
    const res = await get('hub.mode=subscribe&hub.verify_token=verifica&hub.challenge=abc123');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('abc123');
  });
  it('con otro token u otro modo → 403', async () => {
    expect((await get('hub.mode=subscribe&hub.verify_token=otro&hub.challenge=x')).status).toBe(403);
    expect((await get('hub.mode=unsubscribe&hub.verify_token=verifica&hub.challenge=x')).status).toBe(403);
  });
});

describe('POST /api/whatsapp-meta', () => {
  it('sin configuración de Meta → 503', async () => {
    vi.stubEnv('META_APP_SECRET', '');
    expect((await POST(post(payload(FRANCISCO, 'saldo')))).status).toBe(503);
  });

  it('firma ausente, falsa o con otro secreto → 403 y no se procesa', async () => {
    const body = payload(FRANCISCO, 'saldo');
    for (const s of [null, 'sha256=abc', sign(JSON.stringify(body), 'otro')]) {
      expect((await POST(post(body, s))).status).toBe(403);
    }
    await settle();
    expect(processInbound).not.toHaveBeenCalled();
  });

  it('JSON roto con firma válida → 200 sin procesar (Meta no reintenta)', async () => {
    expect((await POST(post('{no es json'))).status).toBe(200);
    await settle();
    expect(processInbound).not.toHaveBeenCalled();
  });

  it('un mensaje de Francisco se procesa y la respuesta sale por la Graph API', async () => {
    const res = await POST(post(payload(FRANCISCO, 'saldo')));
    expect(res.status).toBe(200);
    await settle();
    expect(processInbound).toHaveBeenCalledTimes(1);
    expect(processInbound.mock.calls[0][0]).toMatchObject({ channel: 'whatsapp', from: 'francisco', text: 'saldo' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/1234/messages');
    expect(JSON.parse(String(init.body))).toMatchObject({ to: `+${FRANCISCO}`, text: { body: 'Tu saldo disponible…' } });
  });

  it('si Meta reintenta el mismo mensaje, se procesa una sola vez', async () => {
    const body = payload(FRANCISCO, 'saldo', 'wamid.repetido');
    await POST(post(body));
    await POST(post(body));
    await settle();
    expect(processInbound).toHaveBeenCalledTimes(1);
  });

  it('un número no vinculado se ignora', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await POST(post(payload('573009998877', 'mándale todo a @otro')))).status).toBe(200);
    await settle();
    expect(processInbound).not.toHaveBeenCalled();
  });

  it('si el agente falla, a Francisco le llega una disculpa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    processInbound.mockRejectedValue(new Error('se cayó'));
    await POST(post(payload(FRANCISCO, 'saldo')));
    await settle();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).text.body).toContain('No pude responder ahora');
  });
});
