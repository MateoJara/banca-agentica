// /api/chat/foto: revisa la foto por sus bytes y su tamaño antes de que la lea el agente.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PHOTO_BYTES } from '@/lib/invoices/photo';
import { fakeHeic, fakeJpeg, fakePdf } from '@/test/photos';

const processInvoicePhoto = vi.fn();
vi.mock('@/lib/channels/photo-inbound', () => ({ processInvoicePhoto: (...a: unknown[]) => processInvoicePhoto(...a) }));

const { POST } = await import('./route');

function post(file?: Uint8Array | string, name = 'factura.jpg', headers: Record<string, string> = {}) {
  const body = new FormData();
  if (file instanceof Uint8Array) body.set('photo', new Blob([new Uint8Array(file)]), name);
  else if (typeof file === 'string') body.set('photo', file);
  return POST(new Request('http://localhost/api/chat/foto', { method: 'POST', body, headers }));
}

beforeEach(() => {
  processInvoicePhoto.mockReset();
  processInvoicePhoto.mockResolvedValue({ reply: '📷 Leí la cuenta de cobro…', ids: [1, 2] });
});

describe('POST /api/chat/foto', () => {
  it('una foto JPG válida la lee el agente y devuelve la respuesta, sin caché', async () => {
    const res = await post(fakeJpeg());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ reply: '📷 Leí la cuenta de cobro…', ids: [1, 2] });
    const [userId, photo] = processInvoicePhoto.mock.calls[0];
    expect(userId).toBe('francisco');
    expect(photo.mimeType).toBe('image/jpeg');
  });

  it('el tipo sale de los bytes, no del nombre: un HEIC llamado .jpg es HEIC', async () => {
    await post(fakeHeic(), 'foto.jpg');
    expect(processInvoicePhoto.mock.calls[0][1].mimeType).toBe('image/heic');
  });

  it('sin foto o con texto en vez de archivo → 400', async () => {
    expect((await post()).status).toBe(400);
    expect((await post('hola')).status).toBe(400);
    expect(processInvoicePhoto).not.toHaveBeenCalled();
  });

  it('un PDF renombrado como .jpg → 415, sin llegar al agente', async () => {
    const res = await post(fakePdf(), 'factura.jpg');
    expect(res.status).toBe(415);
    expect((await res.json()).error).toContain('no es una foto');
    expect(processInvoicePhoto).not.toHaveBeenCalled();
  });

  it('de más de 4 MB → 413, aunque el encabezado no lo diga', async () => {
    const res = await post(fakeJpeg(MAX_PHOTO_BYTES + 1));
    expect(res.status).toBe(413);
    expect(processInvoicePhoto).not.toHaveBeenCalled();
  });

  it('si el encabezado ya dice que pesa de más, ni siquiera lee el cuerpo', async () => {
    const res = await post(fakeJpeg(), 'f.jpg', { 'content-length': String(20 * 1024 * 1024) });
    expect(res.status).toBe(413);
  });

  it('si el agente falla → 500 con un mensaje para mostrar, sin detalles internos', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    processInvoicePhoto.mockRejectedValue(new Error('detalle interno'));
    const res = await post(fakeJpeg());
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain('pega el texto');
    expect(JSON.stringify(body)).not.toContain('detalle interno');
  });
});
