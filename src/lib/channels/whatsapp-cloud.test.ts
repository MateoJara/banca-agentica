import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  isValidMetaSignature,
  metaConfigFromEnv,
  parseCloudWebhook,
  verifyWebhook,
  WhatsAppCloudSender,
} from './whatsapp-cloud';

const FRANCISCO = 'whatsapp:+573001112233';
const opts = { linkedPhone: FRANCISCO, userId: 'francisco', now: new Date('2026-11-28T20:00:00Z') };

// Forma del webhook de mensajes de la documentación de Meta
const payload = (from: string, body = 'saldo', extra: object = {}) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: 'WABA_ID',
      changes: [
        {
          field: 'messages',
          value: {
            messaging_product: 'whatsapp',
            metadata: { display_phone_number: '15550001111', phone_number_id: 'PNID' },
            contacts: [{ wa_id: from, profile: { name: 'Francisco' } }],
            messages: [{ id: 'wamid.ABC', from, timestamp: '1795900000', type: 'text', text: { body }, ...extra }],
          },
        },
      ],
    },
  ],
});

describe('verifyWebhook (GET del panel de Meta)', () => {
  const q = (o: Record<string, string>) => new URLSearchParams(o);
  it('devuelve el challenge si el token coincide', () => {
    expect(verifyWebhook(q({ 'hub.mode': 'subscribe', 'hub.verify_token': 'secreto', 'hub.challenge': '1158201444' }), 'secreto')).toBe(
      '1158201444',
    );
  });
  it('null si el token no coincide, falta el modo o no hay token configurado', () => {
    expect(verifyWebhook(q({ 'hub.mode': 'subscribe', 'hub.verify_token': 'otro', 'hub.challenge': '1' }), 'secreto')).toBeNull();
    expect(verifyWebhook(q({ 'hub.verify_token': 'secreto', 'hub.challenge': '1' }), 'secreto')).toBeNull();
    expect(verifyWebhook(q({ 'hub.mode': 'subscribe', 'hub.verify_token': '', 'hub.challenge': '1' }), undefined)).toBeNull();
  });
});

describe('isValidMetaSignature', () => {
  const body = JSON.stringify(payload('573001112233'));
  const sig = 'sha256=' + createHmac('sha256', 'app-secret').update(body).digest('hex');
  it('acepta la firma correcta sobre el cuerpo crudo', () => {
    expect(isValidMetaSignature('app-secret', body, sig)).toBe(true);
  });
  it('rechaza cuerpo cambiado, otra llave, sin prefijo o sin firma', () => {
    expect(isValidMetaSignature('app-secret', body + ' ', sig)).toBe(false);
    expect(isValidMetaSignature('otra', body, sig)).toBe(false);
    expect(isValidMetaSignature('app-secret', body, sig.slice(7))).toBe(false);
    expect(isValidMetaSignature('app-secret', body, null)).toBe(false);
    expect(isValidMetaSignature(undefined, body, sig)).toBe(false);
  });
  it('funciona con tildes y ñ', () => {
    const b = JSON.stringify(payload('573001112233', 'menú ñ'));
    expect(isValidMetaSignature('k', b, 'sha256=' + createHmac('sha256', 'k').update(b).digest('hex'))).toBe(true);
  });
});

describe('parseCloudWebhook', () => {
  it('mensaje de Francisco → InboundMessage con su id de usuario', () => {
    expect(parseCloudWebhook(payload('573001112233', ' saldo '), opts)).toEqual({
      linked: [{ id: 'wamid.ABC', msg: { channel: 'whatsapp', from: 'francisco', text: 'saldo', at: '2026-11-28T20:00:00.000Z' } }],
      unlinked: [],
    });
  });
  it('otro número queda como no vinculado', () => {
    expect(parseCloudWebhook(payload('573009998877'), opts)).toEqual({
      linked: [],
      unlinked: [{ id: 'wamid.ABC', from: '573009998877' }],
    });
  });
  it('sin número configurado nadie queda vinculado', () => {
    expect(parseCloudWebhook(payload('573001112233'), { ...opts, linkedPhone: undefined }).linked).toEqual([]);
  });
  it('actualizaciones de estado (sent/delivered/read) no son mensajes', () => {
    const statuses = {
      object: 'whatsapp_business_account',
      entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.X', status: 'delivered', recipient_id: '573001112233' }] } }] }],
    };
    expect(parseCloudWebhook(statuses, opts)).toEqual({ linked: [], unlinked: [] });
  });
  it('una imagen llega sin texto', () => {
    const r = parseCloudWebhook(payload('573001112233', '', { type: 'image', text: undefined }), opts);
    expect(r.linked[0].msg.text).toBeUndefined();
  });
  it('cualquier otra cosa se ignora', () => {
    expect(parseCloudWebhook({ object: 'page' }, opts)).toEqual({ linked: [], unlinked: [] });
    expect(parseCloudWebhook(null, opts)).toEqual({ linked: [], unlinked: [] });
  });
});

describe('WhatsAppCloudSender', () => {
  it('manda el texto a la Graph API con el token Bearer', async () => {
    const fetchFn = vi.fn(async () => new Response('{"messages":[{"id":"wamid.1"}]}', { status: 200 }));
    await new WhatsAppCloudSender({ token: 'tok', phoneNumberId: 'PNID', graphVersion: 'v27.0' }, fetchFn as unknown as typeof fetch).send(
      FRANCISCO,
      'Hola, Francisco',
    );
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://graph.facebook.com/v27.0/PNID/messages');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body as string)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '+573001112233',
      type: 'text',
      text: { preview_url: true, body: 'Hola, Francisco' },
    });
  });
  it('si Meta rechaza, lanza error con el código y sin el token', async () => {
    const fetchFn = vi.fn(
      async () => new Response(JSON.stringify({ error: { message: 'Re-engagement message', code: 131047 } }), { status: 400 }),
    );
    const err = await new WhatsAppCloudSender({ token: 'tok-secreto', phoneNumberId: 'P', graphVersion: 'v27.0' }, fetchFn as unknown as typeof fetch)
      .send('573001112233', 'x')
      .catch((e) => e);
    expect(String(err)).toContain('131047');
    expect(String(err)).not.toContain('tok-secreto');
  });
});

describe('metaConfigFromEnv', () => {
  it('null si falta algo; versión por defecto si no se da', () => {
    expect(metaConfigFromEnv({ META_WA_TOKEN: 't' })).toBeNull();
    expect(
      metaConfigFromEnv({ META_WA_TOKEN: 't', META_WA_PHONE_NUMBER_ID: 'p', META_APP_SECRET: 's', META_WEBHOOK_VERIFY_TOKEN: 'v' }),
    ).toEqual({ token: 't', phoneNumberId: 'p', appSecret: 's', verifyToken: 'v', graphVersion: 'v25.0' });
  });
});
