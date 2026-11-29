// Criterios del issue #6 (H-20): preview, aprobación con código y estados en el BeloMock.
import { describe, expect, it } from 'vitest';
import type { TransferInput } from './types';
import { BeloMock } from './mock';
import { FRANCISCO_ID } from './francisco';

const convert450: TransferInput = {
  userId: FRANCISCO_ID,
  kind: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  idemKey: 'francisco:idle_balance:2026-11-28',
};

// Reloj controlable para probar el vencimiento
function clock(start = '2026-11-28T14:00:00.000Z') {
  let t = Date.parse(start);
  return { now: () => new Date(t).toISOString(), advance: (ms: number) => (t += ms) };
}

const saldo = async (m: BeloMock, c: 'COLt' | 'USDT') =>
  (await m.getBalances(FRANCISCO_ID)).find((b) => b.currency === c)!.available;

describe('BeloMock.previewTransfer', () => {
  it('cotiza sin mover saldo y deja la operación esperando aprobación', async () => {
    const c = clock();
    const m = new BeloMock(c.now);
    const p = await m.previewTransfer(convert450);
    expect(p.approvalUrl).toBe(`/aprobar/${p.beloRef}`);
    expect(p.expiresAt).toBe('2026-11-28T14:15:00.000Z');
    expect(p.rate).toBe('4000.00');
    expect(p.debits).toEqual([{ amount: '450000.00', currency: 'COLt' }]);
    expect(p.fee.amount).toBe('0.00');
    expect(await saldo(m, 'COLt')).toBe('1450000.00');
    expect((await m.getTransaction(p.beloRef)).status).toBe('awaiting_approval');
    expect(m.getApprovalCode(p.beloRef)).toMatch(/^\d{6}$/);
  });

  it('la misma idemKey devuelve el mismo preview', async () => {
    const m = new BeloMock();
    const a = await m.previewTransfer(convert450);
    const b = await m.previewTransfer(convert450);
    expect(b.beloRef).toBe(a.beloRef);
  });

  it('rechaza montos mayores al saldo, cero o belotag inválido', async () => {
    const m = new BeloMock();
    await expect(m.previewTransfer({ ...convert450, idemKey: 'k1', amount: { amount: '9999999.00', currency: 'COLt' } })).rejects.toThrow(/insuficiente/);
    await expect(m.previewTransfer({ ...convert450, idemKey: 'k2', amount: { amount: '0', currency: 'COLt' } })).rejects.toThrow();
    await expect(
      m.previewTransfer({ ...convert450, idemKey: 'k3', kind: 'transfer_belotag', to: { belotag: 'mama' } }),
    ).rejects.toThrow(/@/);
  });
});

describe('BeloMock.approve', () => {
  it('con el código correcto mueve los saldos y queda en success', async () => {
    const m = new BeloMock();
    const p = await m.previewTransfer(convert450);
    const r = await m.approve(p.beloRef, m.getApprovalCode(p.beloRef)!);
    expect(r).toMatchObject({ ok: true, tx: { status: 'success' } });
    expect(await saldo(m, 'COLt')).toBe('1000000.00');
    expect(await saldo(m, 'USDT')).toBe('233.00'); // 120,50 + 450.000 / 4.000
    expect((await m.getTransaction(p.beloRef)).status).toBe('success');
  });

  it('con el código incorrecto no cambia nada', async () => {
    const m = new BeloMock();
    const p = await m.previewTransfer(convert450);
    const malo = m.getApprovalCode(p.beloRef) === '000000' ? '111111' : '000000';
    expect(await m.approve(p.beloRef, malo)).toEqual({ ok: false, reason: 'bad_code' });
    expect(await saldo(m, 'COLt')).toBe('1450000.00');
    expect((await m.getTransaction(p.beloRef)).status).toBe('awaiting_approval');
  });

  it('no aprueba dos veces, ni después de 15 min, ni una referencia inexistente', async () => {
    const c = clock();
    const m = new BeloMock(c.now);
    const p = await m.previewTransfer(convert450);
    const code = m.getApprovalCode(p.beloRef)!;
    await m.approve(p.beloRef, code);
    expect(await m.approve(p.beloRef, code)).toEqual({ ok: false, reason: 'already_done' });

    const q = await m.previewTransfer({ ...convert450, idemKey: 'otra' });
    c.advance(16 * 60_000);
    expect(await m.approve(q.beloRef, m.getApprovalCode(q.beloRef)!)).toEqual({ ok: false, reason: 'expired' });
    expect((await m.getTransaction(q.beloRef)).status).toBe('failed');
    await expect(
      m.previewTransfer({ ...convert450, idemKey: 'dec', amount: { amount: '100.005', currency: 'COLt' } }),
    ).rejects.toThrow(/decimales/);
    expect(await m.approve('op-nada', '123456')).toEqual({ ok: false, reason: 'not_found' });
  });

  it('un belotag aprobado descuenta COLt y queda en los movimientos', async () => {
    const m = new BeloMock();
    const p = await m.previewTransfer({
      userId: FRANCISCO_ID,
      kind: 'transfer_belotag',
      amount: { amount: '50000.00', currency: 'COLt' },
      to: { belotag: '@mama-francisco' },
      idemKey: 'francisco:send:1',
    });
    await m.approve(p.beloRef, m.getApprovalCode(p.beloRef)!);
    expect(await saldo(m, 'COLt')).toBe('1400000.00');
    const txs = await m.listTransactions(FRANCISCO_ID);
    expect(txs.at(-1)).toMatchObject({ id: p.beloRef, counterparty: '@mama-francisco', status: 'success' });
  });

  it('reset borra previews y operaciones', async () => {
    const m = new BeloMock();
    const p = await m.previewTransfer(convert450);
    m.reset();
    expect(m.getApprovalCode(p.beloRef)).toBeUndefined();
    const nuevo = await m.previewTransfer(convert450);
    expect(nuevo.beloRef).not.toBe(p.beloRef);
  });
});

describe('BeloMock: tasa del dólar que se mueve (fase 1 del rediseño)', () => {
  it('arranca en 4.000 con el promedio del mes en 3.950', async () => {
    const fx = await new BeloMock().getFxRate(FRANCISCO_ID);
    expect(fx).toMatchObject({ copPerUsdt: '4000.00', avg30d: '3950.00' });
  });

  it('la conversión usa la tasa del momento, en las dos direcciones', async () => {
    const c = clock();
    const m = new BeloMock(c.now);
    m.setFxRate(FRANCISCO_ID, '4200');
    const aDolares = await m.previewTransfer({ ...convert450, idemKey: 'a' });
    expect(aDolares.rate).toBe('4200.00');
    const aPesos = await m.previewTransfer({
      ...convert450,
      amount: { amount: '100.00', currency: 'USDT' },
      to: { currency: 'COLt' },
      idemKey: 'b',
    });
    expect(aPesos.rate).toBe('4200.00');
    const code = m.getApprovalCode(aPesos.beloRef)!;
    await m.approve(aPesos.beloRef, code);
    expect(await saldo(m, 'COLt')).toBe('1870000.00'); // 1.450.000 + 100 × 4.200
    expect(await saldo(m, 'USDT')).toBe('20.50');
  });

  it('no acepta una tasa en cero ni negativa, y reiniciar vuelve a 4.000', async () => {
    const m = new BeloMock();
    expect(() => m.setFxRate(FRANCISCO_ID, '0')).toThrow();
    expect(() => m.setFxRate(FRANCISCO_ID, '-5')).toThrow();
    m.setFxRate(FRANCISCO_ID, '4300');
    m.reset();
    expect((await m.getFxRate(FRANCISCO_ID)).copPerUsdt).toBe('4000.00');
  });

  it('un estado guardado sin tasa (de antes) carga con la tasa inicial', async () => {
    const m = new BeloMock();
    const dump = m.dumpState();
    m.loadState({ ...dump, states: dump.states.map(([id, s]) => [id, { ...s, fx: undefined }]) });
    expect((await m.getFxRate(FRANCISCO_ID)).copPerUsdt).toBe('4000.00');
  });
});
