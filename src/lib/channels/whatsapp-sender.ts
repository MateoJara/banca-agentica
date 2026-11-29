// Mensajes salientes por WhatsApp (Twilio sandbox) usando la API REST, sin SDK.
// Se usan para lo que el agente dice por iniciativa propia (propuestas, resultados).
// Recordatorio del sandbox: solo llega si Francisco escribió en las últimas 24 h (D10).
import type { Channel } from '@/contratos';

export type TwilioConfig = { accountSid: string; authToken: string; from: string };

/** Lee la configuración de las variables de entorno; null si falta algo (modo sin WhatsApp). */
export function twilioConfigFromEnv(env: Record<string, string | undefined> = process.env): TwilioConfig | null {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM } = env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_WHATSAPP_FROM) return null;
  return { accountSid: TWILIO_ACCOUNT_SID, authToken: TWILIO_AUTH_TOKEN, from: TWILIO_WHATSAPP_FROM };
}

export class WhatsAppSender implements Channel {
  constructor(
    private config: TwilioConfig,
    private fetchFn: typeof fetch = fetch,
    private timeoutMs = 8000,
  ) {}

  /** `to` en formato "whatsapp:+57...". Lanza error si Twilio no acepta el mensaje. */
  async send(to: string, text: string): Promise<void> {
    const { accountSid, authToken, from } = this.config;
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ From: from, To: to, Body: text }).toString(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) {
      // Twilio devuelve { code, message }; nunca se registra el token
      const detail = await res.json().catch(() => ({}) as { code?: number; message?: string });
      throw new Error(`Twilio respondió ${res.status}${detail.code ? ` (código ${detail.code})` : ''}: ${detail.message ?? 'sin detalle'}`);
    }
  }
}
