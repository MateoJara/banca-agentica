import { describe, expect, it } from 'vitest';
import { computeTwilioSignature, isValidTwilioSignature } from './twilio-signature';

// Ejemplo de la documentación de seguridad de webhooks de Twilio (token de ejemplo, no real).
// Las firmas esperadas se verificaron con getExpectedTwilioSignature del SDK oficial (twilio@5.3.0).
const TOKEN = '12345';
const URL_EJEMPLO = 'https://mycompany.com/myapp.php?foo=1&bar=2';
const PARAMS = {
  CallSid: 'CA1234567890ABCDE',
  Caller: '+12349013030',
  Digits: '1234',
  From: '+12349013030',
  To: '+18005551212',
};
const FIRMA_DOC = '0/KCTR6DLpKmkAf8muzZqo1nDgQ=';

describe('firma de Twilio', () => {
  it('coincide con el SDK oficial en el ejemplo de la documentación', () => {
    expect(computeTwilioSignature(TOKEN, URL_EJEMPLO, PARAMS)).toBe(FIRMA_DOC);
  });

  it('coincide con el SDK oficial con tildes y ñ (mensaje de WhatsApp)', () => {
    const params = { Body: 'menú ñ', From: 'whatsapp:+573001112233' };
    expect(computeTwilioSignature('tok', 'https://x.vercel.app/api/whatsapp', params)).toBe(
      'eJlwsbSnHCye2geUh9YwzxO2B7o=',
    );
  });

  it('acepta la firma correcta', () => {
    expect(isValidTwilioSignature(TOKEN, FIRMA_DOC, URL_EJEMPLO, PARAMS)).toBe(true);
  });

  it('rechaza si cambia un parámetro', () => {
    expect(isValidTwilioSignature(TOKEN, FIRMA_DOC, URL_EJEMPLO, { ...PARAMS, Digits: '9999' })).toBe(false);
  });

  it('rechaza si cambia la URL', () => {
    expect(isValidTwilioSignature(TOKEN, FIRMA_DOC, 'https://otro.com/x', PARAMS)).toBe(false);
  });

  it('rechaza sin firma o sin token configurado', () => {
    expect(isValidTwilioSignature(TOKEN, null, URL_EJEMPLO, PARAMS)).toBe(false);
    expect(isValidTwilioSignature(undefined, FIRMA_DOC, URL_EJEMPLO, PARAMS)).toBe(false);
  });

  it('rechaza una firma de otro largo sin lanzar error', () => {
    expect(isValidTwilioSignature(TOKEN, 'corta', URL_EJEMPLO, PARAMS)).toBe(false);
  });
});
