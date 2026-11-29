// "Reenviar código" y "Cancelar operación" del BeloMock (pantalla /aprobar).
import { describe, expect, it } from 'vitest';
import { BeloMock, MAX_CODE_RESENDS } from './mock';
import { FRANCISCO_ID } from './francisco';
import type { TransferInput } from './types';

const convert: TransferInput = {
  userId: FRANCISCO_ID,
  kind: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  idemKey: 'francisco:idle_balance:2026-11-28',
};

describe('resendApprovalCode', () => {
  it('genera un código nuevo: el anterior ya no sirve y el nuevo sí', async () => {
    const m = new BeloMock();
    const { beloRef } = await m.previewTransfer(convert);
    const old = m.getApprovalCode(beloRef)!;
    let r = m.resendApprovalCode(beloRef);
    // En el improbable caso de repetir el mismo código, se reenvía otra vez
    while (r.ok && r.code === old) r = m.resendApprovalCode(beloRef);
    expect(r.ok).toBe(true);
    expect(await m.approve(beloRef, old)).toMatchObject({ ok: false, reason: 'bad_code' });
    expect(await m.approve(beloRef, m.getApprovalCode(beloRef)!)).toMatchObject({ ok: true });
  });
  it(`máximo ${MAX_CODE_RESENDS} reenvíos`, async () => {
    const m = new BeloMock();
    const { beloRef } = await m.previewTransfer(convert);
    for (let i = 0; i < MAX_CODE_RESENDS; i++) expect(m.resendApprovalCode(beloRef).ok).toBe(true);
    expect(m.resendApprovalCode(beloRef)).toEqual({ ok: false, reason: 'limit' });
  });
  it('no existe o ya terminó', async () => {
    const m = new BeloMock();
    expect(m.resendApprovalCode('nada')).toEqual({ ok: false, reason: 'not_found' });
    const { beloRef } = await m.previewTransfer(convert);
    await m.approve(beloRef, m.getApprovalCode(beloRef)!);
    expect(m.resendApprovalCode(beloRef)).toEqual({ ok: false, reason: 'already_done' });
  });
});

describe('cancel', () => {
  it('cancela sin mover plata y ya no se puede aprobar', async () => {
    const m = new BeloMock();
    const { beloRef } = await m.previewTransfer(convert);
    expect(m.cancel(beloRef)).toEqual({ ok: true });
    expect((await m.getBalances(FRANCISCO_ID)).find((b) => b.currency === 'COLt')!.available).toBe('1450000.00');
    expect(await m.approve(beloRef, m.getApprovalCode(beloRef)!)).toMatchObject({ ok: false, reason: 'already_done' });
    expect(m.cancel(beloRef)).toEqual({ ok: false });
  });
});
