// Facturas en archivo por los canales: cómo llega el adjunto por Meta, Twilio y correo.
import { describe, expect, it, vi } from 'vitest';
import { FileTooBigError, MAX_FILE_BYTES } from '@/lib/agent/invoice-file';
import { SAMPLE_INVOICES } from '@/lib/invoices';
import {
  emailAddress,
  invoiceAttachment,
  isAuthorizedEmailRequest,
  parseInboundEmail,
  processEmailInvoice,
  type InboundEmail,
} from './email';
import { downloadMetaMedia, parseCloudWebhook } from './whatsapp-cloud';
import { parseTwilioMessage } from './whatsapp';

const FRANCISCO = 'whatsapp:+573001112233';
const opts = { linkedPhone: FRANCISCO, userId: 'francisco', now: new Date('2026-11-28T20:00:00Z') };

const metaMessage = (m: object) => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ value: { messages: [{ id: 'wamid.F', from: '573001112233', ...m }] } }] }],
});

describe('Meta: documentos y fotos', () => {
  it('un PDF trae su id, tipo y nombre; el pie de foto queda como texto', () => {
    const { linked } = parseCloudWebhook(
      metaMessage({
        type: 'document',
        document: { id: 'MEDIA1', mime_type: 'application/pdf', filename: 'factura.pdf', caption: 'la del internet' },
      }),
      opts,
    );
    expect(linked[0].media).toEqual({ mediaId: 'MEDIA1', mimeType: 'application/pdf', filename: 'factura.pdf' });
    expect(linked[0].msg.text).toBe('la del internet');
  });

  it('una foto sin pie de foto', () => {
    const { linked } = parseCloudWebhook(metaMessage({ type: 'image', image: { id: 'MEDIA2', mime_type: 'image/jpeg' } }), opts);
    expect(linked[0].media).toEqual({ mediaId: 'MEDIA2', mimeType: 'image/jpeg' });
    expect(linked[0].msg.text).toBeUndefined();
  });

  it('un texto no trae archivo', () => {
    const { linked } = parseCloudWebhook(metaMessage({ type: 'text', text: { body: 'saldo' } }), opts);
    expect(linked[0].media).toBeUndefined();
  });

  it('descarga: pide la URL a la Graph API y baja el archivo con el token', async () => {
    const fetchFn = vi.fn(async (url: string, _init?: RequestInit) =>
      url.includes('graph.facebook.com')
        ? Response.json({ url: 'https://lookaside.fbsbx.com/x', mime_type: 'application/pdf', file_size: 4 })
        : new Response(new Uint8Array([37, 80, 68, 70])),
    );
    const bytes = await downloadMetaMedia({ token: 'TOKEN', graphVersion: 'v25.0' }, 'MEDIA1', fetchFn as unknown as typeof fetch);
    expect(bytes).toEqual(new Uint8Array([37, 80, 68, 70]));
    expect(fetchFn.mock.calls[0][0]).toBe('https://graph.facebook.com/v25.0/MEDIA1');
    expect(new Headers(fetchFn.mock.calls[1][1]?.headers).get('authorization')).toBe('Bearer TOKEN');
  });

  it('descarga: no baja archivos de más de 4 MB', async () => {
    const fetchFn = vi.fn(async () => Response.json({ url: 'https://lookaside.fbsbx.com/x', file_size: MAX_FILE_BYTES + 1 }));
    await expect(
      downloadMetaMedia({ token: 'T', graphVersion: 'v25.0' }, 'M', fetchFn as unknown as typeof fetch),
    ).rejects.toBeInstanceOf(FileTooBigError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('Twilio: adjuntos', () => {
  it('guarda la URL y el tipo del adjunto', () => {
    const r = parseTwilioMessage(
      { From: FRANCISCO, Body: '', NumMedia: '1', MediaUrl0: 'https://api.twilio.com/m/1', MediaContentType0: 'application/pdf' },
      opts,
    );
    expect(r.linked && r.media).toEqual({ url: 'https://api.twilio.com/m/1', mimeType: 'application/pdf' });
  });
});

const b64 = (s: string) => Buffer.from(s).toString('base64');

describe('correo: lectura del JSON', () => {
  it('formato de Postmark', () => {
    const email = parseInboundEmail({
      MessageID: 'm-1',
      From: 'Francisco <FRANCISCO@correo.test>',
      FromFull: { Email: 'Francisco@Correo.test' },
      Subject: 'Factura internet',
      TextBody: 'Adjunto la factura',
      Attachments: [{ Name: 'factura.pdf', Content: b64('%PDF'), ContentType: 'application/pdf', ContentLength: 4 }],
    });
    expect(email).toMatchObject({ id: 'm-1', from: 'francisco@correo.test', subject: 'Factura internet' });
    expect(email?.attachments).toEqual([{ filename: 'factura.pdf', mimeType: 'application/pdf', contentBase64: b64('%PDF') }]);
  });

  it('formato genérico', () => {
    const email = parseInboundEmail({ from: 'francisco@correo.test', subject: 's', text: 't', attachments: [] });
    expect(email).toMatchObject({ from: 'francisco@correo.test', text: 't', attachments: [] });
  });

  it('sin remitente no es un correo', () => {
    expect(parseInboundEmail({ Subject: 'x' })).toBeNull();
    expect(parseInboundEmail(null)).toBeNull();
  });

  it('dirección limpia', () => {
    expect(emailAddress('Francisco Gómez <Francisco@Correo.test>')).toBe('francisco@correo.test');
  });
});

describe('correo: clave del webhook', () => {
  const basic = (user: string, pass: string) => new Headers({ authorization: 'Basic ' + b64(`${user}:${pass}`) });
  it('acepta Basic Auth con la clave como contraseña o el encabezado x-correo-token', () => {
    expect(isAuthorizedEmailRequest(basic('correo', 'clave-larga'), 'clave-larga')).toBe(true);
    expect(isAuthorizedEmailRequest(new Headers({ 'x-correo-token': 'clave-larga' }), 'clave-larga')).toBe(true);
  });
  it('rechaza sin clave, con otra clave o sin secreto configurado', () => {
    expect(isAuthorizedEmailRequest(new Headers(), 'clave-larga')).toBe(false);
    expect(isAuthorizedEmailRequest(basic('correo', 'otra'), 'clave-larga')).toBe(false);
    expect(isAuthorizedEmailRequest(basic('correo', ''), undefined)).toBe(false);
  });
});

describe('correo: factura de Francisco', () => {
  const email = (o: Partial<InboundEmail>): InboundEmail => ({
    from: 'francisco@correo.test',
    subject: 'Factura',
    text: '',
    attachments: [],
    ...o,
  });
  function deps() {
    return {
      record: vi.fn((_u: string, _f: 'francisco' | 'agente', _t: string) => 1),
      replyFile: vi.fn(async (_u: string, _file: { load(): Promise<Uint8Array> }) => 'respuesta del archivo'),
      replyText: vi.fn(async (_u: string, _t: string) => 'respuesta del texto'),
      notify: vi.fn(async (_u: string, _t: string) => ({})),
    };
  }

  it('con PDF adjunto: lo lee y avisa por la conversación y WhatsApp', async () => {
    const d = deps();
    const out = await processEmailInvoice(
      'francisco',
      email({ attachments: [{ filename: 'f.pdf', mimeType: 'application/pdf', contentBase64: b64('%PDF') }] }),
      d,
    );
    expect(out).toBe('answered');
    expect(d.record).toHaveBeenCalledWith('francisco', 'francisco', '[correo «Factura»] [archivo: f.pdf]');
    expect(d.notify).toHaveBeenCalledWith('francisco', 'Me llegó tu correo «Factura».\nrespuesta del archivo');
    expect(Buffer.from(await d.replyFile.mock.calls[0][1].load()).toString()).toBe('%PDF');
  });

  it('sin adjunto pero con la cuenta de cobro en el texto', async () => {
    const d = deps();
    expect(await processEmailInvoice('francisco', email({ text: SAMPLE_INVOICES.normal }), d)).toBe('answered');
    expect(d.replyText).toHaveBeenCalledWith('francisco', SAMPLE_INVOICES.normal);
  });

  it('un correo cualquiera no hace nada', async () => {
    const d = deps();
    expect(await processEmailInvoice('francisco', email({ text: 'Hola, ¿cómo vas?' }), d)).toBe('no_invoice');
    expect(d.notify).not.toHaveBeenCalled();
    expect(d.record).not.toHaveBeenCalled();
  });

  it('un adjunto que no es PDF ni foto se ignora', () => {
    const word = { filename: 'a.docx', mimeType: 'application/msword', contentBase64: 'AA==' };
    expect(invoiceAttachment(email({ attachments: [word] }))).toBeUndefined();
  });

  it('adjunto de más de 4 MB', async () => {
    const big = 'A'.repeat(Math.ceil(((MAX_FILE_BYTES + 100) * 4) / 3));
    const file = invoiceAttachment(email({ attachments: [{ mimeType: 'application/pdf', contentBase64: big }] }))!;
    await expect(file.load()).rejects.toBeInstanceOf(FileTooBigError);
  });
});
