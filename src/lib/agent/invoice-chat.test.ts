import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, Proposal } from '@/contratos';
import { analyzeInvoice, SAMPLE_INVOICES } from '@/lib/invoices';
import { looksLikeInvoice } from './invoice-chat';
import { handleMessage, NO_ENTENDI, type RouterDeps } from './router';
import type { TransferCommand, TransferResult } from './transfers';

const msg = (text: string): InboundMessage => ({ channel: 'web', from: 'laura', text, at: '2026-11-28T15:00:00-05:00' });

const proposal = { id: 'p1', userId: 'laura', ruleType: 'manual_transfer', action: 'transfer_belotag', amount: { amount: '89900.00', currency: 'COLt' },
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
    expect(proposeTransfer).toHaveBeenCalledWith('laura', {
      type: 'send',
      amount: { amount: '89900.00', currency: 'COLt' },
      contact: '@conexion-hogar',
    });
    expect(r).toContain('Te propongo enviar $89.900 a @conexion-hogar'); // sigue el flujo de siempre: ella confirma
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
