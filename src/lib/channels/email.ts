// Facturas por correo. Un servicio de correo entrante (Postmark por defecto) recibe el correo en una
// dirección propia y lo reenvía como JSON a /api/correo. Aquí se valida, se lee y se responde.
// - Autenticación: la clave CORREO_WEBHOOK_SECRET como contraseña de Basic Auth (Postmark la manda si
//   la URL del webhook es https://correo:CLAVE@…) o en el encabezado x-correo-token.
// - Solo los correos de FRANCISCO_EMAIL dan pie a una respuesta: cualquiera puede escribir a esa dirección.
// - La respuesta va a la conversación de Francisco y a su WhatsApp (notifier), no se contesta el correo.
import { timingSafeEqual } from 'node:crypto';
import { attachmentLabel, isSupportedFile, MAX_FILE_BYTES, FileTooBigError, type Attachment } from '@/lib/agent/invoice-file';
import { looksLikeInvoice } from '@/lib/agent/invoice-chat';

export type EmailAttachment = { filename?: string; mimeType: string; contentBase64: string };

export type InboundEmail = {
  id?: string;
  from: string; // solo la dirección, en minúsculas
  subject: string;
  text: string;
  attachments: EmailAttachment[];
};

/** "Francisco Gómez <Francisco@Correo.com>" → "francisco@correo.com". */
export function emailAddress(from: string | undefined | null): string {
  const raw = (from ?? '').trim();
  const inAngles = /<([^>]+)>/.exec(raw)?.[1] ?? raw;
  return inAngles.trim().toLowerCase();
}

type PostmarkPayload = {
  MessageID?: string;
  From?: string;
  FromFull?: { Email?: string };
  Subject?: string;
  TextBody?: string;
  StrippedTextReply?: string;
  Attachments?: { Name?: string; Content?: string; ContentType?: string }[];
};
type GenericPayload = {
  id?: string;
  from?: string;
  subject?: string;
  text?: string;
  attachments?: { filename?: string; contentType?: string; content?: string }[];
};

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** Lee el JSON de Postmark (o uno genérico {from, subject, text, attachments}). null si no es un correo. */
export function parseInboundEmail(payload: unknown): InboundEmail | null {
  if (!payload || typeof payload !== 'object') return null;
  const pm = payload as PostmarkPayload;
  const g = payload as GenericPayload;
  const from = emailAddress(str(pm.FromFull?.Email) ?? str(pm.From) ?? str(g.from));
  if (!from.includes('@')) return null;

  const pmFiles = Array.isArray(pm.Attachments) ? pm.Attachments : [];
  const gFiles = Array.isArray(g.attachments) ? g.attachments : [];
  const attachments: EmailAttachment[] = [
    ...pmFiles.map((a) => ({ filename: str(a.Name), mimeType: str(a.ContentType) ?? '', contentBase64: str(a.Content) ?? '' })),
    ...gFiles.map((a) => ({ filename: str(a.filename), mimeType: str(a.contentType) ?? '', contentBase64: str(a.content) ?? '' })),
  ].filter((a) => a.contentBase64);

  return {
    id: str(pm.MessageID) ?? str(g.id),
    from,
    subject: (str(pm.Subject) ?? str(g.subject) ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
    text: (str(pm.TextBody) ?? str(g.text) ?? '').slice(0, 20_000),
    attachments,
  };
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** true si la petición trae la clave del webhook (Basic Auth o x-correo-token). */
export function isAuthorizedEmailRequest(headers: Headers, secret: string | undefined): boolean {
  if (!secret) return false;
  const token = headers.get('x-correo-token');
  if (token && safeEqual(token, secret)) return true;
  const auth = headers.get('authorization') ?? '';
  if (!auth.startsWith('Basic ')) return false;
  const decoded = Buffer.from(auth.slice(6), 'base64').toString('utf8');
  const password = decoded.slice(decoded.indexOf(':') + 1);
  return decoded.includes(':') && safeEqual(password, secret);
}

/** El primer adjunto que sea una factura legible (PDF o foto), como Attachment. */
export function invoiceAttachment(email: InboundEmail): Attachment | undefined {
  const a = email.attachments.find((f) => isSupportedFile(f.mimeType));
  if (!a) return undefined;
  return {
    mimeType: a.mimeType,
    filename: a.filename,
    load: async () => {
      // base64 ocupa 4/3 del archivo: se revisa antes de decodificar
      if ((a.contentBase64.length * 3) / 4 > MAX_FILE_BYTES + 3) throw new FileTooBigError();
      return new Uint8Array(Buffer.from(a.contentBase64, 'base64'));
    },
  };
}

export type EmailDeps = {
  record(userId: string, from: 'francisco' | 'agente', text: string): number;
  replyFile(userId: string, file: Attachment): Promise<string>;
  replyText(userId: string, text: string): Promise<string>;
  /** Guarda la respuesta en la conversación y la manda por WhatsApp. */
  notify(userId: string, text: string): Promise<unknown>;
};

export type EmailOutcome = 'answered' | 'no_invoice';

/** Responde una factura que llegó por correo (adjunta o en el cuerpo). Debe llamarse dentro de withDemoState. */
export async function processEmailInvoice(userId: string, email: InboundEmail, deps: EmailDeps): Promise<EmailOutcome> {
  const file = invoiceAttachment(email);
  const body = email.text.trim();
  if (!file && !looksLikeInvoice(body)) return 'no_invoice';

  const asunto = email.subject ? ` «${email.subject}»` : '';
  deps.record(userId, 'francisco', `[correo${asunto}] ${file ? attachmentLabel(file) : 'cuenta de cobro en el texto'}`);
  const reply = file ? await deps.replyFile(userId, file) : await deps.replyText(userId, body);
  await deps.notify(userId, `Me llegó tu correo${asunto}.\n${reply}`);
  return 'answered';
}
