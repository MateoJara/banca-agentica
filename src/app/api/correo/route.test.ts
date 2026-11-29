// Correo entrante: clave, remitente, sin duplicados y la respuesta en la conversación de Francisco.
// Con los módulos reales del agente (sin IA ni WhatsApp en las pruebas).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { ARCHIVO_SIN_IA } from '@/lib/agent/invoice-file';
import { FRANCISCO_ID } from '@/lib/belo';
import { SAMPLE_INVOICES } from '@/lib/invoices';
import { resetOrchestrator } from '@/lib/orchestrator';

// after() de Next corre después de responder; aquí se guarda y se espera a mano
const pending: Promise<unknown>[] = [];
vi.mock('next/server', () => ({ after: (fn: () => Promise<unknown>) => void pending.push(fn()) }));

const { POST } = await import('./route');

const SECRET = 'clave-del-correo';
let seq = 0;

function post(body: object, auth: string | null = 'correo:' + SECRET) {
  return new Request('https://demo.example/api/correo', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(auth ? { authorization: 'Basic ' + Buffer.from(auth).toString('base64') } : {}),
    },
    body: JSON.stringify({ MessageID: `m-${++seq}`, ...body }),
  });
}

const settle = () => Promise.all(pending.splice(0));
const conversation = () => getNotifier().list(FRANCISCO_ID).map((m) => `${m.from}: ${m.text}`);

beforeEach(() => {
  vi.stubEnv('CORREO_WEBHOOK_SECRET', SECRET);
  vi.stubEnv('FRANCISCO_EMAIL', 'francisco@correo.test');
  vi.stubEnv('LLM_PROVIDER', 'none');
  getNotifier().reset();
  resetOrchestrator();
});

describe('/api/correo', () => {
  it('sin configurar responde 503', async () => {
    vi.stubEnv('CORREO_WEBHOOK_SECRET', '');
    expect((await POST(post({ From: 'francisco@correo.test' }))).status).toBe(503);
  });

  it('sin la clave responde 401 y no hace nada', async () => {
    expect((await POST(post({ From: 'francisco@correo.test' }, null))).status).toBe(401);
    expect((await POST(post({ From: 'francisco@correo.test' }, 'correo:otra'))).status).toBe(401);
    await settle();
    expect(conversation()).toEqual([]);
  });

  it('correo de otra persona: 200 sin hacer nada', async () => {
    const res = await POST(post({ From: 'estafador@correo.test', TextBody: SAMPLE_INVOICES.normal }));
    expect(res.status).toBe(200);
    await settle();
    expect(conversation()).toEqual([]);
  });

  it('factura en el texto del correo de Francisco: la lee y le responde en la conversación', async () => {
    const res = await POST(post({ From: 'Francisco <Francisco@Correo.test>', Subject: 'Internet', TextBody: SAMPLE_INVOICES.subida }));
    expect(res.status).toBe(200);
    await settle();
    const conv = conversation();
    expect(conv[0]).toBe('francisco: [correo «Internet»] cuenta de cobro en el texto');
    expect(conv[1]).toContain('agente: Me llegó tu correo «Internet».');
    expect(conv[1]).toContain('Subió 35,03%');
  });

  it('PDF adjunto sin IA: pide pegar el texto', async () => {
    await POST(
      post({
        From: 'francisco@correo.test',
        Subject: 'Factura',
        Attachments: [{ Name: 'f.pdf', ContentType: 'application/pdf', Content: Buffer.from('%PDF').toString('base64') }],
      }),
    );
    await settle();
    expect(conversation()).toEqual(['francisco: [correo «Factura»] [archivo: f.pdf]', `agente: Me llegó tu correo «Factura».\n${ARCHIVO_SIN_IA}`]);
  });

  it('formato del script de Gmail (scripts/gmail-facturas.gs): x-correo-token y JSON genérico', async () => {
    const req = new Request('https://demo.example/api/correo', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-correo-token': SECRET },
      body: JSON.stringify({
        id: '18c0gmail',
        from: 'francisco@correo.test',
        subject: 'Factura internet',
        text: 'Te reenvío la factura',
        attachments: [{ filename: 'f.pdf', contentType: 'application/pdf', content: Buffer.from('%PDF').toString('base64') }],
      }),
    });
    expect((await POST(req)).status).toBe(200);
    await settle();
    expect(conversation()[0]).toBe('francisco: [correo «Factura internet»] [archivo: f.pdf]');
  });

  it('el mismo correo reintentado no se procesa dos veces', async () => {
    const body = { MessageID: 'repetido', From: 'francisco@correo.test', TextBody: SAMPLE_INVOICES.subida };
    const req = () =>
      new Request('https://demo.example/api/correo', {
        method: 'POST',
        headers: { authorization: 'Basic ' + Buffer.from('c:' + SECRET).toString('base64') },
        body: JSON.stringify(body),
      });
    await POST(req());
    await POST(req());
    await settle();
    expect(conversation()).toHaveLength(2);
  });
});
