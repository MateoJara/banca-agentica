import { describe, expect, it, vi } from 'vitest';
import { twilioConfigFromEnv, WhatsAppSender } from './whatsapp-sender';

const config = { accountSid: 'AC_prueba', authToken: 'token_prueba', from: 'whatsapp:+14155238886' };

describe('twilioConfigFromEnv', () => {
  it('null si falta alguna variable (la app corre sin WhatsApp)', () => {
    expect(twilioConfigFromEnv({ TWILIO_ACCOUNT_SID: 'AC1' })).toBeNull();
  });
  it('arma la configuración completa', () => {
    expect(
      twilioConfigFromEnv({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_WHATSAPP_FROM: 'whatsapp:+1' }),
    ).toEqual({ accountSid: 'AC1', authToken: 't', from: 'whatsapp:+1' });
  });
});

describe('WhatsAppSender', () => {
  it('llama a la API de Twilio con autenticación básica y el formulario correcto', async () => {
    const fetchFn = vi.fn(async () => new Response('{}', { status: 201 }));
    await new WhatsAppSender(config, fetchFn as unknown as typeof fetch).send('whatsapp:+573001112233', 'Hola, Francisco');

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC_prueba/Messages.json');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Basic ' + Buffer.from('AC_prueba:token_prueba').toString('base64'),
    );
    const body = new URLSearchParams(init.body as string);
    expect(body.get('From')).toBe('whatsapp:+14155238886');
    expect(body.get('To')).toBe('whatsapp:+573001112233');
    expect(body.get('Body')).toBe('Hola, Francisco');
  });

  it('si Twilio rechaza, lanza un error con el código y sin el token', async () => {
    const fetchFn = vi.fn(
      async () => new Response(JSON.stringify({ code: 63016, message: 'Fuera de la ventana de 24 h' }), { status: 400 }),
    );
    const err = await new WhatsAppSender(config, fetchFn as unknown as typeof fetch).send('whatsapp:+57', 'x').catch((e) => e);
    expect(String(err)).toContain('63016');
    expect(String(err)).not.toContain('token_prueba');
  });
});
