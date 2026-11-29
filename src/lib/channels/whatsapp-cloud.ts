// WhatsApp Cloud API de Meta (directo, sin Twilio). Se usa cuando WHATSAPP_PROVIDER=meta.
// - Firma: X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(cuerpo crudo, App Secret).
// - Entrada: entry[].changes[].value.messages[] (las actualizaciones de estado traen statuses[] y se ignoran).
// - Salida: POST https://graph.facebook.com/<versión>/<PHONE_NUMBER_ID>/messages con token Bearer.
// Solo el número vinculado de Francisco da órdenes, igual que con Twilio.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Channel, InboundMessage } from '@/contratos';
import { fetchLimited, FileTooBigError, MAX_FILE_BYTES } from '@/lib/agent/invoice-file';

export type MetaConfig = {
  token: string; // token de acceso (el temporal del panel dura poco: hay que renovarlo)
  phoneNumberId: string; // id del número de WhatsApp en Meta (no es el número)
  appSecret: string; // para validar la firma de los webhooks
  verifyToken: string; // el que inventamos y pegamos en el panel de Meta
  graphVersion: string;
};

/** null si falta algo: la ruta responde 503 y el notificador no envía por Meta. */
export function metaConfigFromEnv(env: Record<string, string | undefined> = process.env): MetaConfig | null {
  const { META_WA_TOKEN, META_WA_PHONE_NUMBER_ID, META_APP_SECRET, META_WEBHOOK_VERIFY_TOKEN } = env;
  if (!META_WA_TOKEN || !META_WA_PHONE_NUMBER_ID || !META_APP_SECRET || !META_WEBHOOK_VERIFY_TOKEN) return null;
  return {
    token: META_WA_TOKEN,
    phoneNumberId: META_WA_PHONE_NUMBER_ID,
    appSecret: META_APP_SECRET,
    verifyToken: META_WEBHOOK_VERIFY_TOKEN,
    graphVersion: env.META_GRAPH_VERSION || 'v25.0',
  };
}

/** Responde la verificación GET del panel de Meta: devuelve hub.challenge solo si el token coincide. */
export function verifyWebhook(params: URLSearchParams, verifyToken: string | undefined): string | null {
  if (!verifyToken) return null;
  if (params.get('hub.mode') !== 'subscribe') return null;
  if (params.get('hub.verify_token') !== verifyToken) return null;
  return params.get('hub.challenge');
}

export function isValidMetaSignature(appSecret: string | undefined, rawBody: string, header: string | null): boolean {
  if (!appSecret || !header?.startsWith('sha256=')) return false;
  const expected = Buffer.from('sha256=' + createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex'));
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/** Solo dígitos: "whatsapp:+57 300…" y "57300…" se comparan igual. */
export const digitsOnly = (p: string | undefined | null) => (p ?? '').replace(/\D/g, '');

type CloudMedia = { id?: string; mime_type?: string; filename?: string; caption?: string };
type CloudMessage = {
  id: string;
  from?: string;
  type: string;
  timestamp?: string;
  text?: { body?: string };
  document?: CloudMedia;
  image?: CloudMedia;
};

/** Archivo que mandó Francisco (factura en PDF o foto). Se descarga aparte con downloadMetaMedia. */
export type CloudMediaRef = { mediaId: string; mimeType: string; filename?: string };
type CloudPayload = {
  object?: string;
  entry?: { changes?: { value?: { messages?: CloudMessage[]; statuses?: unknown[] } }[] }[];
};

export type ParsedCloud = {
  linked: { id: string; msg: InboundMessage; media?: CloudMediaRef }[];
  unlinked: { id: string; from: string }[];
};

/** Saca los mensajes entrantes del webhook. Ignora estados (sent/delivered/read). */
export function parseCloudWebhook(
  payload: unknown,
  opts: { linkedPhone: string | undefined; userId: string; now?: Date },
): ParsedCloud {
  const out: ParsedCloud = { linked: [], unlinked: [] };
  const p = payload as CloudPayload;
  if (p?.object !== 'whatsapp_business_account') return out;
  const linked = digitsOnly(opts.linkedPhone);
  for (const entry of p.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const m of change.value?.messages ?? []) {
        const from = digitsOnly(m.from);
        if (!linked || from !== linked) {
          out.unlinked.push({ id: m.id, from });
          continue;
        }
        // Documento o foto: el pie de foto queda como texto y el archivo va aparte (facturas en archivo)
        const file = m.type === 'document' ? m.document : m.type === 'image' ? m.image : undefined;
        const media: CloudMediaRef | undefined =
          file?.id ? { mediaId: file.id, mimeType: file.mime_type ?? '', ...(file.filename ? { filename: file.filename } : {}) } : undefined;
        const text = m.type === 'text' ? m.text?.body : file?.caption;
        out.linked.push({
          id: m.id,
          msg: {
            channel: 'whatsapp',
            from: opts.userId,
            // Audios, stickers, etc.: sin texto (el router responde con el menú)
            text: text?.trim() || undefined,
            at: (opts.now ?? new Date()).toISOString(),
          },
          ...(media ? { media } : {}),
        });
      }
    }
  }
  return out;
}

export class WhatsAppCloudSender implements Channel {
  constructor(
    private config: Pick<MetaConfig, 'token' | 'phoneNumberId' | 'graphVersion'>,
    private fetchFn: typeof fetch = fetch,
    private timeoutMs = 8000,
  ) {}

  /** `to` en cualquier formato con el indicativo ("whatsapp:+57…", "+57…", "57…"). */
  async send(to: string, text: string): Promise<void> {
    const { token, phoneNumberId, graphVersion } = this.config;
    const res = await this.fetchFn(
      `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: '+' + digitsOnly(to),
          type: 'text',
          text: { preview_url: true, body: text },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      },
    );
    if (!res.ok) {
      // Meta devuelve { error: { message, code } }; nunca se registra el token
      const detail = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } };
      throw new Error(
        `Meta respondió ${res.status}${detail.error?.code ? ` (código ${detail.error.code})` : ''}: ${detail.error?.message ?? 'sin detalle'}`,
      );
    }
  }
}

/**
 * Descarga un archivo de WhatsApp: primero se pide su URL a la Graph API y luego se baja con el mismo
 * token (la URL de Meta dura unos minutos). Lanza FileTooBigError si pasa de MAX_FILE_BYTES.
 */
export async function downloadMetaMedia(
  config: Pick<MetaConfig, 'token' | 'graphVersion'>,
  mediaId: string,
  fetchFn: typeof fetch = fetch,
): Promise<Uint8Array> {
  const auth = { Authorization: `Bearer ${config.token}` };
  const res = await fetchFn(`https://graph.facebook.com/${config.graphVersion}/${encodeURIComponent(mediaId)}`, {
    headers: auth,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Meta respondió ${res.status} al pedir el archivo`);
  const info = (await res.json()) as { url?: string; file_size?: number };
  if (!info.url) throw new Error('Meta no devolvió la URL del archivo');
  if ((info.file_size ?? 0) > MAX_FILE_BYTES) throw new FileTooBigError();
  return fetchLimited(info.url, { headers: auth }, fetchFn);
}
