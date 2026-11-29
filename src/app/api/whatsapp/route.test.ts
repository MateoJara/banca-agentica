// Webhook de Twilio (H-31): la firma se valida antes de todo y solo el número de Francisco da órdenes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeTwilioSignature } from '@/lib/channels/twilio-signature';
import { NO_VINCULADO } from '@/lib/channels/whatsapp';

const processInbound = vi.fn();
vi.mock('@/lib/channels/inbound', () => ({ processInbound: (...a: unknown[]) => processInbound(...a) }));

const { POST } = await import('./route');

const TOKEN = 'token-de-prueba';
const FRANCISCO = 'whatsapp:+573001112233';
const PUBLIC_URL = 'https://demo.example/api/whatsapp';

function request(
  params: Record<string, string>,
  opts: { signature?: string | null; url?: string; headers?: Record<string, string> } = {},
) {
  const signature = opts.signature === undefined ? computeTwilioSignature(TOKEN, PUBLIC_URL, params) : opts.signature;
  return new Request(opts.url ?? PUBLIC_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      ...(signature ? { 'x-twilio-signature': signature } : {}),
      ...opts.headers,
    },
    body: new URLSearchParams(params).toString(),
  });
}

const deFrancisco = { From: FRANCISCO, Body: 'saldo', NumMedia: '0' };

beforeEach(() => {
  vi.stubEnv('TWILIO_AUTH_TOKEN', TOKEN);
  vi.stubEnv('FRANCISCO_PHONE', FRANCISCO);
  processInbound.mockReset();
  processInbound.mockResolvedValue({ reply: 'Tu saldo: <$1.450.000> & más', ids: [1, 2] });
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/whatsapp', () => {
  it('un cuerpo que no es formulario → 400', async () => {
    const res = await POST(new Request(PUBLIC_URL, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'hola' }));
    expect(res.status).toBe(400);
    expect(processInbound).not.toHaveBeenCalled();
  });

  it('sin firma, con firma falsa o firmada con otro token → 403 y no se ejecuta nada', async () => {
    for (const signature of [null, 'firma-falsa', computeTwilioSignature('otro-token', PUBLIC_URL, deFrancisco)]) {
      const res = await POST(request(deFrancisco, { signature }));
      expect(res.status).toBe(403);
    }
    expect(processInbound).not.toHaveBeenCalled();
  });

  it('si cambian un parámetro después de firmar → 403', async () => {
    const signature = computeTwilioSignature(TOKEN, PUBLIC_URL, deFrancisco);
    const res = await POST(request({ ...deFrancisco, Body: 'mándale 5 millones a @otro' }, { signature }));
    expect(res.status).toBe(403);
  });

  it('sin TWILIO_AUTH_TOKEN en el servidor nunca acepta', async () => {
    vi.stubEnv('TWILIO_AUTH_TOKEN', '');
    expect((await POST(request(deFrancisco))).status).toBe(403);
  });

  it('un número no vinculado recibe el aviso y no se ejecuta nada', async () => {
    const res = await POST(request({ From: 'whatsapp:+573009998877', Body: 'saldo' }));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(NO_VINCULADO);
    expect(processInbound).not.toHaveBeenCalled();
  });

  it('Francisco recibe la respuesta del agente en TwiML, con el texto escapado', async () => {
    const res = await POST(request(deFrancisco));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/xml');
    const body = await res.text();
    expect(body).toContain('<Message>Tu saldo: &lt;$1.450.000&gt; &amp; más</Message>');
    expect(processInbound).toHaveBeenCalledTimes(1);
    expect(processInbound.mock.calls[0][0]).toMatchObject({ channel: 'whatsapp', from: 'francisco', text: 'saldo' });
  });

  it('detrás del proxy de Vercel valida contra la URL pública (x-forwarded-proto y host)', async () => {
    const res = await POST(
      request(deFrancisco, {
        url: 'http://localhost:3000/api/whatsapp',
        headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'demo.example' },
      }),
    );
    expect(res.status).toBe(200);
    expect(processInbound).toHaveBeenCalledTimes(1);
  });

  it('si el agente falla, Francisco recibe una disculpa y no un error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    processInbound.mockRejectedValue(new Error('se cayó'));
    const res = await POST(request(deFrancisco));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('No pude responder ahora');
  });
});

describe('URL pública detrás de un túnel', () => {
  it('si el host público trae puerto, se respeta', async () => {
    const url = 'https://demo.example:8443/api/whatsapp';
    const signature = computeTwilioSignature(TOKEN, url, deFrancisco);
    const res = await POST(
      request(deFrancisco, { signature, url: 'http://localhost:3000/api/whatsapp', headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'demo.example:8443' } }),
    );
    expect(res.status).toBe(200);
  });
});
