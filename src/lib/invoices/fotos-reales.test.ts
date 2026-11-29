// Las 16 fotos reales de Sample_facturas (transcritas y sin datos personales): cada una debe leerse bien.
import { describe, expect, it } from 'vitest';
import type { LlmClient } from '@/lib/agent/llm';
import { fakeJpeg } from '@/test/photos';
import { EXAMEN_TRANSCRITO, FOTOS_REALES, type FotoEsperada } from './fixtures/fotos-reales';
import { ISSUER_UNKNOWN } from './extract';
import { analyzeInvoice } from './index';
import { analyzeInvoicePhoto, type Photo } from './photo';

const photo: Photo = { mimeType: 'image/jpeg', bytes: fakeJpeg() };
const iaQueDevuelve = (text: string): LlmClient => ({ complete: async () => text });
// Lo mismo pegado como texto, sin el encabezado de la IA (TIPO / EMISOR / ---)
const sinEncabezado = (t: string) => t.replace(/^TIPO:.*\n(EMISOR:.*\n)?---\n/, '');

describe('fotos reales: con la transcripción de la IA', () => {
  it.each(FOTOS_REALES.map((f) => [f.id, f.que, f] as const))('%s · %s', async (_id, _que, f) => {
    const r = await analyzeInvoicePhoto(photo, { llm: iaQueDevuelve(f.ia) });
    const e = f.esperado;
    if (e.tipo === 'no_es_factura') {
      expect(r).toEqual({ ok: false, reason: 'not_invoice' });
      return;
    }
    if (e.tipo === 'ilegible') {
      expect(r).toEqual({ ok: false, reason: 'unreadable' });
      return;
    }
    expect(r.ok).toBe(true);
    if (!r.ok || !r.analysis.ok) throw new Error(`no se leyó: ${JSON.stringify(r)}`);
    const leida = e as Extract<FotoEsperada, { monto: string }>;
    expect(r.analysis.fields.amount.amount).toBe(leida.monto);
    expect(r.analysis.paid).toBe(leida.tipo === 'pagado');
    expect(r.analysis.fields.issuer).toMatch(leida.emisor);
    // Ninguna de estas trae belotag: nunca se puede proponer pagar sola
    expect(r.analysis.safeToPay).toBe(false);
  });
});

describe('fotos reales: el mismo texto pegado en el chat, sin el encabezado de la IA', () => {
  const conTexto = FOTOS_REALES.filter((f) => f.esperado.tipo === 'pagado' || f.esperado.tipo === 'por_pagar');
  it.each(conTexto.map((f) => [f.id, f.que, f] as const))('%s · %s', async (_id, _que, f) => {
    const r = await analyzeInvoice(sinEncabezado(f.ia));
    if (!r.ok) throw new Error(r.reason);
    const e = f.esperado as Extract<typeof f.esperado, { monto: string }>;
    expect(r.fields.amount.amount).toBe(e.monto);
    expect(r.paid).toBe(e.tipo === 'pagado');
    // Sin el encabezado, el nombre sale del texto o se dice que no se ve; nunca un monto, un código o un título
    expect(r.fields.issuer).not.toMatch(/\$|\d{3,}|^(cop|visa|master|autofill|producto|tu |en los |revisa|total)/i);
  });
});

describe('cuando no se ve quién cobra', () => {
  const sinNombre = FOTOS_REALES.filter((f) => f.ia.includes('EMISOR: NO_VISIBLE'));
  it('la IA dice NO_VISIBLE: no se toma como nombre y el mensaje lo dice', async () => {
    expect(sinNombre.length).toBeGreaterThanOrEqual(2);
    for (const f of sinNombre) {
      const r = await analyzeInvoice(f.ia);
      if (!r.ok) throw new Error(r.reason);
      expect(r.fields.issuer).toBe(ISSUER_UNKNOWN);
      expect(r.message).toContain('no se ve el nombre del comercio');
    }
  });
});

describe('lo que no es un cobro', () => {
  it('un examen transcrito no se vuelve una factura de $20', async () => {
    const r = await analyzeInvoice(EXAMEN_TRANSCRITO);
    expect(r.ok).toBe(false);
  });
});
