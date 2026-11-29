import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, Proposal } from '@/contratos';
import { analyzeInvoice, SAMPLE_INVOICES } from '@/lib/invoices';
import { invoiceTextFrom, looksLikeInvoice, looksLikeOneLineInvoice, splitInvoiceLabels } from './invoice-chat';
import { handleMessage, NO_ENTENDI, type RouterDeps } from './router';
import type { TransferCommand, TransferResult } from './transfers';

const msg = (text: string): InboundMessage => ({ channel: 'web', from: 'francisco', text, at: '2026-11-28T15:00:00-05:00' });

const proposal = { id: 'p1', userId: 'francisco', ruleType: 'manual_transfer', action: 'transfer_belotag', amount: { amount: '89900.00', currency: 'COLt' },
  to: { belotag: '@conexion-hogar' }, inputs: {}, calculation: '', balanceAfter: { amount: '1360100.00', currency: 'COLt' },
  idemKey: 'k', status: 'proposed', expiresAt: '2026-11-28T15:15:00-05:00' } as Proposal;

function makeDeps() {
  const proposeTransfer = vi.fn(async (_u: string, _c: TransferCommand): Promise<TransferResult> => ({ kind: 'proposed', proposal }));
  const deps: RouterDeps = {
    getBalances: async () => [],
    getCushion: async () => '300000',
    analyzeInvoice: (t) => analyzeInvoice(t, {}),
    proposeTransfer,
  };
  return { deps, proposeTransfer };
}

describe('looksLikeInvoice', () => {
  it.each(Object.entries(SAMPLE_INVOICES))('la factura "%s" se reconoce', (_n, text) => {
    expect(looksLikeInvoice(text)).toBe(true);
  });
  it.each(['saldo', '¿me alcanza para 280 mil?', 'mándale 50 mil a mamá', 'total\nvalor\nhola', '', undefined])(
    '%j no es una factura',
    (t) => {
      expect(looksLikeInvoice(t)).toBe(false);
    },
  );
});

describe('facturas en el chat (issue #20)', () => {
  it('sin alertas: lee la factura y propone el pago al belotag, con la aprobación de siempre', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const r = await handleMessage(msg(SAMPLE_INVOICES.normal), deps);
    expect(r).toContain('Leí la cuenta de cobro de Conexión Hogar');
    expect(proposeTransfer).toHaveBeenCalledWith('francisco', {
      type: 'send',
      amount: { amount: '89900.00', currency: 'COLt' },
      contact: '@conexion-hogar',
    });
    expect(r).toContain('Te propongo enviar $89.900 a @conexion-hogar'); // sigue el flujo de siempre: él confirma
  });

  it('el monto subió 35%: solo avisa y NO propone pagar', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const r = await handleMessage(msg(SAMPLE_INVOICES.subida), deps);
    expect(r).toContain('Subió 35,03%');
    expect(r).toContain('No la pago sin que la revises');
    expect(proposeTransfer).not.toHaveBeenCalled();
  });

  it('otro belotag: solo avisa y NO propone pagar', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const r = await handleMessage(msg(SAMPLE_INVOICES.otroBelotag), deps);
    expect(r).toContain('cerezos-pagos2');
    expect(proposeTransfer).not.toHaveBeenCalled();
  });

  it('emisor nuevo: NO propone pagar y le dice cómo hacerlo si confirma el belotag (#20, safeToPay)', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const nueva = `Gimnasio Barrio Fit
Cuenta de cobro N.º 77
Concepto: Mensualidad diciembre
Total a pagar: $95.000
Pagar a @barrio-fit`;
    const r = await handleMessage(msg(nueva), deps);
    expect(r).toContain('Es la primera factura de este emisor');
    expect(r).toContain('*mándale $95.000 a @barrio-fit*');
    expect(proposeTransfer).not.toHaveBeenCalled();
  });

  it('si no se pudo leer, lo dice sin inventar nada', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const r = await handleMessage(msg('hola\nesto no\nes una factura\ntotal sin monto $'), deps);
    expect(r).not.toContain('Leí la cuenta');
    expect(proposeTransfer).not.toHaveBeenCalled();
  });

  it('sin analyzeInvoice en las dependencias, el texto largo se trata como cualquier otro', async () => {
    const { deps } = makeDeps();
    delete deps.analyzeInvoice;
    expect(await handleMessage(msg(SAMPLE_INVOICES.normal), deps)).toBe(NO_ENTENDI);
  });
});

// Al pegar en un campo de una línea el navegador borra los saltos: "Conexión HogarCuenta de cobro N.º…"
const enUnaLinea = (t: string) => t.replace(/\n/g, '');

describe('facturas que llegan en una sola línea', () => {
  it.each(Object.entries(SAMPLE_INVOICES))('la factura "%s" junta en una línea se reconoce', (_n, text) => {
    expect(looksLikeOneLineInvoice(enUnaLinea(text))).toBe(true);
  });

  it.each(['mándale 50 mil a @sofi', 'el total fue $50.000', 'factura de $80.000 sin belotag', 'pagué la factura a @sofi', ''])(
    '%j no es una factura en una línea',
    (t) => {
      expect(looksLikeOneLineInvoice(t)).toBe(false);
    },
  );

  it('vuelve a partir las líneas en las etiquetas conocidas', () => {
    expect(splitInvoiceLabels(enUnaLinea(SAMPLE_INVOICES.otroBelotag))).toBe(SAMPLE_INVOICES.otroBelotag);
    expect(splitInvoiceLabels(enUnaLinea(SAMPLE_INVOICES.normal))).toBe(SAMPLE_INVOICES.normal);
    expect(splitInvoiceLabels('Conexión Hogar S.A.S.NIT 900.123.456-7Servicio de internet noviembreTOTAL A PAGAR: $89.900Pagar a: @conexion-hogar')).toBe(
      'Conexión Hogar S.A.S.\nNIT 900.123.456-7\nServicio de internet noviembre\nTOTAL A PAGAR: $89.900\nPagar a: @conexion-hogar',
    );
    // No parte palabras en minúscula: "subtotal" sigue entero
    expect(splitInvoiceLabels('Subtotal $10.000')).toBe('Subtotal $10.000');
  });

  it('una factura de varias líneas se analiza tal cual; un mensaje normal no va a facturas', () => {
    expect(invoiceTextFrom(SAMPLE_INVOICES.normal)).toBe(SAMPLE_INVOICES.normal);
    expect(invoiceTextFrom('saldo')).toBeNull();
  });

  it('normal, en una línea: lee la factura y propone el pago con la aprobación de siempre', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const r = await handleMessage(msg(enUnaLinea(SAMPLE_INVOICES.normal)), deps);
    expect(r).toContain('Leí la cuenta de cobro de Conexión Hogar');
    expect(proposeTransfer).toHaveBeenCalledWith('francisco', { type: 'send', amount: { amount: '89900.00', currency: 'COLt' }, contact: '@conexion-hogar' });
  });

  it('subió 35%, en una línea: avisa y NO propone pagar', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const r = await handleMessage(msg(enUnaLinea(SAMPLE_INVOICES.subida)), deps);
    expect(r).toContain('Subió 35,03%');
    expect(proposeTransfer).not.toHaveBeenCalled();
  });

  it('otro belotag, en una línea: avisa del cambio de belotag y NO propone pagar ni pasa por la IA', async () => {
    const { deps, proposeTransfer } = makeDeps();
    const converse = vi.fn();
    const r = await handleMessage(msg(enUnaLinea(SAMPLE_INVOICES.otroBelotag)), { ...deps, converse } as RouterDeps);
    expect(r).toContain('@cerezos-pagos2');
    expect(r).toContain('@admin-cerezos');
    expect(proposeTransfer).not.toHaveBeenCalled();
    expect(converse).not.toHaveBeenCalled();
  });
});
