// Descargas del resumen (/resumen): Excel y PDF.
import { inflateRawSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import * as data from '@/lib/dashboard/data';
import { GET as excel } from './excel/route';
import { GET as pdf } from './pdf/route';

beforeEach(async () => {
  vi.restoreAllMocks();
  await resetDemo();
});

describe('GET /api/resumen/excel y /api/resumen/pdf', () => {
  it('Excel: archivo .xlsx para descargar, sin caché', async () => {
    const res = await excel();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="resumen-2026-laura.xlsx"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const buf = Buffer.from(await res.arrayBuffer());
    expect(res.headers.get('content-length')).toBe(String(buf.length));
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    // El primer archivo del ZIP es [Content_Types].xml y se puede leer
    const nameLen = buf.readUInt16LE(26);
    expect(buf.subarray(30, 30 + nameLen).toString()).toBe('[Content_Types].xml');
    const size = buf.readUInt32LE(18);
    expect(inflateRawSync(buf.subarray(30 + nameLen, 30 + nameLen + size)).toString()).toContain('spreadsheetml');
  });

  it('PDF: archivo .pdf para descargar', async () => {
    const res = await pdf();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="resumen-2026-laura.pdf"');
    const text = Buffer.from(await res.arrayBuffer()).toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('si algo falla responde 503 sin mostrar detalles internos', async () => {
    vi.spyOn(data, 'getDashboard').mockRejectedValue(new Error('secreto interno'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const get of [excel, pdf]) {
      const res = await get();
      expect(res.status).toBe(503);
      expect(await res.text()).toBe('No se pudo generar el resumen');
    }
  });
});
