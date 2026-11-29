// Respuesta del agente a la foto de una factura: mismos criterios que con texto y un mensaje claro por caso.
import { describe, expect, it, vi } from 'vitest';
import type { Proposal } from '@/contratos';
import { analyzeInvoice, SAMPLE_INVOICES } from '@/lib/invoices';
import type { Photo, PhotoAnalysis } from '@/lib/invoices/photo';
import { fakeJpeg } from '@/test/photos';
import { invoiceCard } from './card-builders';
import type { ChatCard } from './cards';
import { FOTO, invoicePhotoReply, invoiceReply, REVISA_FOTO, type InvoiceDeps } from './invoice-chat';
import type { TransferCommand, TransferResult } from './transfers';

const photo: Photo = { mimeType: 'image/jpeg', bytes: fakeJpeg() };
const proposal = {
  id: 'prop-007',
  userId: 'francisco',
  ruleType: 'manual_transfer',
  action: 'transfer_belotag',
  amount: { amount: '89900.00', currency: 'COLt' },
  to: { belotag: '@conexion-hogar' },
  inputs: {},
  calculation: '',
  balanceAfter: { amount: '1360100.00', currency: 'COLt' },
  idemKey: 'k',
  status: 'proposed',
  expiresAt: '2026-11-28T15:15:00-05:00',
} as Proposal;

/** Lee la "foto" como si la IA hubiera transcrito `text`. */
const readAs = (text: string) => async (): Promise<PhotoAnalysis> => ({ ok: true, transcription: text, analysis: await analyzeInvoice(text, {}) });

function deps(read: InvoiceDeps['readPhoto']) {
  let card: ChatCard | undefined;
  const proposeTransfer = vi.fn(async (_u: string, _c: TransferCommand): Promise<TransferResult> => ({ kind: 'proposed', proposal }));
  const d: InvoiceDeps = { analyzeInvoice: (t) => analyzeInvoice(t, {}), proposeTransfer, readPhoto: read, card: (c) => (card = c) };
  return { d, proposeTransfer, card: () => card };
}

describe('invoicePhotoReply', () => {
  it('factura que coincide: propone el pago, pide revisar contra la foto y la tarjeta trae la propuesta', async () => {
    const { d, proposeTransfer, card } = deps(readAs(SAMPLE_INVOICES.normal));
    const text = await invoicePhotoReply('francisco', photo, d);
    expect(text.startsWith('📷 Leí la cuenta de cobro de Conexión Hogar: $89.900 a @conexion-hogar')).toBe(true);
    expect(text).toContain('Te propongo enviar $89.900 a @conexion-hogar');
    expect(text.endsWith(REVISA_FOTO)).toBe(true);
    expect(proposeTransfer).toHaveBeenCalledWith('francisco', { type: 'send', amount: { amount: '89900.00', currency: 'COLt' }, contact: '@conexion-hogar' });
    expect(card()).toMatchObject({ kind: 'invoice', source: 'photo', issuer: 'Conexión Hogar', warnings: [], proposal: { id: 'prop-007' } });
  });

  it('si subió más de 20%: avisa, no propone y la tarjeta trae la alerta', async () => {
    const { d, proposeTransfer, card } = deps(readAs(SAMPLE_INVOICES.subida));
    const text = await invoicePhotoReply('francisco', photo, d);
    expect(text).toContain('Subió 35');
    expect(text).toContain('No la pago sin que la revises.');
    expect(proposeTransfer).not.toHaveBeenCalled();
    const c = card();
    expect(c && c.kind === 'invoice' && c.warnings[0]).toContain('Subió 35');
    expect(c && c.kind === 'invoice' && c.proposal).toBeUndefined();
  });

  it('cada problema de la foto tiene su mensaje y siempre deja la salida de pegar el texto', async () => {
    for (const reason of ['no_llm', 'not_invoice', 'unreadable', 'failed'] as const) {
      const { d, proposeTransfer } = deps(async () => ({ ok: false, reason }));
      expect(await invoicePhotoReply('francisco', photo, d)).toBe(FOTO[reason]);
      expect(proposeTransfer).not.toHaveBeenCalled();
    }
    for (const msg of Object.values(FOTO)) expect(msg).toMatch(/pega|Pega|Toma/);
  });

  it('sin lector de fotos (sin IA) lo dice', async () => {
    const { d } = deps(undefined);
    expect(await invoicePhotoReply('francisco', photo, { ...d, readPhoto: undefined })).toBe(FOTO.no_llm);
  });

  it('si la foto se leyó pero no trae total, pide otra foto', async () => {
    const { d } = deps(readAs('Conexión Hogar\nGracias por su pago\nVuelva pronto'));
    expect(await invoicePhotoReply('francisco', photo, d)).toBe(FOTO.cannot_parse);
  });
});

describe('invoiceReply (texto pegado) también deja la tarjeta', () => {
  it('con alertas, tarjeta de factura de texto sin propuesta', async () => {
    const { d, card, proposeTransfer } = deps(undefined);
    await invoiceReply('francisco', SAMPLE_INVOICES.otroBelotag, d);
    expect(proposeTransfer).not.toHaveBeenCalled();
    expect(card()).toMatchObject({ kind: 'invoice', source: 'text' });
    const c = card();
    expect(c && c.kind === 'invoice' && c.warnings.length).toBeGreaterThan(0);
  });
  it('sin alertas, la tarjeta trae la propuesta y el texto no pide revisar la foto', async () => {
    const { d, card } = deps(undefined);
    const text = await invoiceReply('francisco', SAMPLE_INVOICES.normal, d);
    expect(text).not.toContain(REVISA_FOTO);
    expect(card()).toMatchObject({ kind: 'invoice', source: 'text', proposal: { id: 'prop-007' } });
  });
});

describe('invoiceCard', () => {
  it('emisor nuevo: sin alertas pero con la nota de confirmar el belotag', async () => {
    const r = await analyzeInvoice('Taller Bici Sur\nCuenta de cobro N.º 77\nTotal a pagar: $45.000\nPagar a @bici-sur', {});
    if (!r.ok) throw new Error('no se leyó');
    const c = invoiceCard(r, 'photo');
    expect(c).toMatchObject({ kind: 'invoice', warnings: [], belotag: '@bici-sur' });
    expect(c.kind === 'invoice' && c.note).toContain('primera factura');
  });
});
