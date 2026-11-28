import { describe, expect, it } from 'vitest';
import { normalizePhone, parseTwilioMessage, twiml } from './whatsapp';

const LAURA = 'whatsapp:+573001112233';
const opts = { linkedPhone: LAURA, userId: 'laura', now: new Date('2026-11-28T20:00:00Z') };

describe('parseTwilioMessage', () => {
  it('mensaje de Laura → InboundMessage con su id de usuario', () => {
    const r = parseTwilioMessage({ From: LAURA, Body: ' saldo ', NumMedia: '0' }, opts);
    expect(r).toEqual({
      linked: true,
      msg: { channel: 'whatsapp', from: 'laura', text: 'saldo', mediaUrl: undefined, at: '2026-11-28T20:00:00.000Z' },
    });
  });

  it('número no vinculado → linked false (no se ejecuta nada)', () => {
    expect(parseTwilioMessage({ From: 'whatsapp:+573009998877', Body: 'saldo' }, opts)).toEqual({ linked: false });
  });

  it('sin número configurado nadie queda vinculado', () => {
    expect(parseTwilioMessage({ From: LAURA, Body: 'saldo' }, { ...opts, linkedPhone: undefined })).toEqual({
      linked: false,
    });
  });

  it('ignora espacios en el número configurado', () => {
    const r = parseTwilioMessage({ From: LAURA, Body: 'hola' }, { ...opts, linkedPhone: 'whatsapp:+57 300 111 2233' });
    expect(r.linked).toBe(true);
  });

  it('guarda la URL de la imagen si viene adjunta', () => {
    const r = parseTwilioMessage({ From: LAURA, Body: '', NumMedia: '1', MediaUrl0: 'https://api.twilio.com/m/1' }, opts);
    expect(r.linked && r.msg).toMatchObject({ text: undefined, mediaUrl: 'https://api.twilio.com/m/1' });
  });
});

describe('twiml', () => {
  it('envuelve el texto y escapa caracteres de XML', () => {
    expect(twiml('Saldo <1> & "2"')).toBe(
      '<?xml version="1.0" encoding="UTF-8"?><Response><Message>Saldo &lt;1&gt; &amp; &quot;2&quot;</Message></Response>',
    );
  });
  it('sin texto responde vacío', () => {
    expect(twiml()).toBe('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  });
});

describe('normalizePhone', () => {
  it('quita espacios y pasa a minúsculas', () => {
    expect(normalizePhone(' WhatsApp:+57 300 ')).toBe('whatsapp:+57300');
  });
});
