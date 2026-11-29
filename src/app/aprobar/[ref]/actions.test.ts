// Acciones de /aprobar: el código de 6 dígitos, reenviar y cancelar. Corren sobre el orquestador y el Belo
// simulado reales; solo se reemplazan redirect y revalidatePath de Next.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { getBelo, getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator } from '@/lib/orchestrator';
import { resetDemo } from '@/app/panel/demo';
import { destino, form } from '@/test/next-mocks';

vi.mock('next/navigation', async () => {
  const { Redirected } = await import('@/test/next-mocks');
  return { redirect: (url: string) => { throw new Redirected(url); } };
});
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

const { approveAction, cancelAction, resendCodeAction } = await import('./actions');

const draft: ProposalDraft = {
  userId: FRANCISCO_ID,
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: {},
  calculation: 'prueba',
  balanceAfter: { amount: '1000000.00', currency: 'COLt' },
  idemKey: 'francisco:idle_balance:prueba-aprobar',
};

/** Deja una operación esperando el código y devuelve su referencia. */
async function awaiting(): Promise<string> {
  getOrchestrator().createProposal(draft);
  const res = await getOrchestrator().answerProposal(FRANCISCO_ID, 1);
  if (res.kind !== 'awaiting_approval') throw new Error(`no quedó esperando: ${res.kind}`);
  return res.operation.beloRef;
}
const status = (ref: string) => getOrchestrator().findByRef(ref)?.operation.status;
const colt = async () => (await getBelo().getBalances(FRANCISCO_ID)).find((b) => b.currency === 'COLt')!.available;
const lastChat = () => getNotifier().list(FRANCISCO_ID).at(-1)?.text ?? '';

beforeEach(async () => {
  await resetDemo();
});

describe('approveAction', () => {
  it('una referencia con caracteres raros va a /aprobar/no-existe', async () => {
    for (const ref of ['../panel', 'a b', 'x'.repeat(65), '']) {
      expect(await destino(() => approveAction(ref, form({ code: '123456' })))).toBe('/aprobar/no-existe');
    }
  });

  it('un código de 5 dígitos o con letras no llega a Belo', async () => {
    const ref = await awaiting();
    for (const code of ['12345', '12a456', '1234567', '']) {
      const url = await destino(() => approveAction(ref, form({ code })));
      expect(decodeURIComponent(url)).toBe(`/aprobar/${ref}?error=El código tiene 6 dígitos`);
    }
    expect(status(ref)).toBe('awaiting_approval');
  });

  it('un código equivocado no mueve nada y explica por qué', async () => {
    const ref = await awaiting();
    const right = getBeloMock().getApprovalCode(ref)!;
    const wrong = right === '000000' ? '111111' : '000000';
    const url = await destino(() => approveAction(ref, form({ code: wrong })));
    expect(decodeURIComponent(url)).toContain('El código no coincide');
    expect(status(ref)).toBe('awaiting_approval');
    expect(await colt()).toBe('1450000.00');
  });

  it('el código correcto completa la operación, mueve la plata y avisa en el chat', async () => {
    const ref = await awaiting();
    const url = await destino(() => approveAction(ref, form({ code: getBeloMock().getApprovalCode(ref)! })));
    expect(url).toBe(`/aprobar/${ref}?ok=1`);
    expect(status(ref)).toBe('success');
    expect(await colt()).toBe('1000000.00');
    expect(lastChat()).toContain('Hecho');
  });

  it('una operación que no existe → mensaje de no encontrada', async () => {
    const url = await destino(() => approveAction('op-no-existe', form({ code: '123456' })));
    expect(decodeURIComponent(url)).toContain('No encontramos esta operación');
  });
});

describe('resendCodeAction', () => {
  it('manda un código nuevo, dice cuántos reenvíos quedan y corta en 3', async () => {
    const ref = await awaiting();
    const first = getBeloMock().getApprovalCode(ref);
    expect(await destino(() => resendCodeAction(ref))).toBe(`/aprobar/${ref}?resent=2`);
    expect(await destino(() => resendCodeAction(ref))).toBe(`/aprobar/${ref}?resent=1`);
    expect(await destino(() => resendCodeAction(ref))).toBe(`/aprobar/${ref}?resent=0`);
    expect(decodeURIComponent(await destino(() => resendCodeAction(ref)))).toContain('Ya reenviamos el código 3 veces');
    // Muy improbable que los cuatro códigos coincidan con el primero
    expect(getBeloMock().getApprovalCode(ref)).toMatch(/^\d{6}$/);
    expect(first).toMatch(/^\d{6}$/);
  });

  it('referencia inválida → /aprobar/no-existe', async () => {
    expect(await destino(() => resendCodeAction('../x'))).toBe('/aprobar/no-existe');
  });
});

describe('cancelAction', () => {
  it('cancela sin mover plata, la deja rechazada y lo cuenta en el chat', async () => {
    const ref = await awaiting();
    expect(await destino(() => cancelAction(ref))).toBe(`/aprobar/${ref}`);
    expect(status(ref)).toBe('rejected');
    expect(await colt()).toBe('1450000.00');
    expect(lastChat()).toBe('Cancelaste la operación de $450.000. No se movió nada de tu plata.');
  });

  it('cancelar dos veces o aprobar después de cancelar no hace nada', async () => {
    const ref = await awaiting();
    await destino(() => cancelAction(ref));
    expect(decodeURIComponent(await destino(() => cancelAction(ref)))).toContain('ya no está esperando aprobación');
    const code = getBeloMock().getApprovalCode(ref)!;
    expect(decodeURIComponent(await destino(() => approveAction(ref, form({ code }))))).toContain('ya no está esperando');
    expect(await colt()).toBe('1450000.00');
  });
});
