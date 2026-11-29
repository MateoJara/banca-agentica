// Descargas del resumen (/resumen): Excel y PDF.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import * as data from '@/lib/dashboard/data';
import { unzip } from '@/lib/dashboard/unzip';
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
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="resumen-2026-francisco.xlsx"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const buf = Buffer.from(await res.arrayBuffer());
    expect(res.headers.get('content-length')).toBe(String(buf.length));
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    // Es la plantilla Resumen.xlsx: sus 7 hojas, con los datos de Francisco
    const files = new Map(unzip(buf).map((f) => [f.name, f.data.toString('utf8')]));
    expect(files.get('[Content_Types].xml')).toContain('spreadsheetml');
    const sheets = [...files.get('xl/workbook.xml')!.matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((m) => m[1]);
    expect(sheets).toEqual(['Resumen Mensual', 'Resumen Semanal', 'Resumen Ingresos', 'Revisión tarjeta', 'Gastos_Tarjeta_de_Credito', 'Ingresos', 'Gastos']);
    expect(files.get('xl/worksheets/sheet7.xml')).toContain('Arriendo');
  });

  it('PDF: archivo .pdf para descargar', async () => {
    const res = await pdf();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="resumen-2026-francisco.pdf"');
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
