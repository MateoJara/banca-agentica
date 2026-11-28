// Valida X-Twilio-Signature sin el SDK de Twilio.
// Algoritmo (docs de Twilio, "Webhooks security"): a la URL completa se le pegan los parámetros
// POST ordenados por nombre (nombre + valor, sin separadores); se firma con HMAC-SHA1 usando el
// Auth Token y se codifica en base64.
import { createHmac, timingSafeEqual } from 'node:crypto';

export function computeTwilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');
}

export function isValidTwilioSignature(
  authToken: string | undefined,
  signature: string | null | undefined,
  url: string,
  params: Record<string, string>,
): boolean {
  if (!authToken || !signature) return false;
  const expected = Buffer.from(computeTwilioSignature(authToken, url, params));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
