// Acciones del panel: lista blanca de redirecciones, validación de montos, horas y dólar, metas y Rechazar.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { getBelo, FRANCISCO_ID } from '@/lib/belo';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator } from '@/lib/orchestrator';
import { nowIso } from '@/lib/watcher/clock';
import { destino, form } from '@/test/next-mocks';
import { getDemoSnapshot, resetDemo } from './demo';

vi.mock('next/navigation', async () => {
  const { Redirected } = await import('@/test/next-mocks');
  return { redirect: (url: string) => { throw new Redirected(url); } };
});
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

const actions = await import('./actions');

const colt = async () => (await getBelo().getBalances(FRANCISCO_ID)).find((b) => b.currency === 'COLt')!.available;

beforeEach(async () => {
  await resetDemo();
});

describe('redirecciones: solo a páginas de la app', () => {
  it('returnTo externo o raro vuelve a /panel', async () => {
    for (const returnTo of ['https://otro.sitio', '//evil.com', '/panel/../../etc', 'javascript:alert(1)', '']) {
      const url = await destino(() => actions.rejectProposalAction(form({ proposalId: 'nada', returnTo })));
      expect(url.startsWith('/panel?error=')).toBe(true);
    }
  });
  it('returnTo permitido se respeta', async () => {
    for (const returnTo of ['/historial', '/metas']) {
      const url = await destino(() => actions.rejectProposalAction(form({ proposalId: 'nada', returnTo })));
      expect(url.startsWith(`${returnTo}?error=`)).toBe(true);
    }
  });
});

describe('simulateAction', () => {
  it('acepta "45.000" con puntos de miles y mueve el saldo', async () => {
    const url = await destino(() => actions.simulateAction(form({ kind: 'expense', amount: '45.000', currency: 'COLt' })));
    expect(url).toBe('/panel');
    expect(await colt()).toBe('1405000.00');
  });
  it('un monto con letras, un tipo inventado o un gasto mayor al saldo da error sin mover nada', async () => {
    for (const f of [
      { kind: 'expense', amount: 'abc', currency: 'COLt' },
      { kind: 'robo', amount: '1000', currency: 'COLt' },
      { kind: 'expense', amount: '99999999', currency: 'COLt' },
    ]) {
      expect((await destino(() => actions.simulateAction(form(f)))).startsWith('/panel?error=')).toBe(true);
    }
    expect(await colt()).toBe('1450000.00');
  });
});

describe('advanceAction y dollarRateAction', () => {
  it('las horas van entre 0 y 48', async () => {
    const before = nowIso();
    for (const hours of ['0', '-1', '49', 'mucho']) {
      expect((await destino(() => actions.advanceAction(form({ hours })))).startsWith('/panel?error=')).toBe(true);
    }
    expect(nowIso()).toBe(before);
    expect(await destino(() => actions.advanceAction(form({ hours: '1' })))).toBe('/panel');
    expect(Date.parse(nowIso()) - Date.parse(before)).toBe(3_600_000);
  });
  it('el dólar acepta "4.200" y rechaza letras', async () => {
    expect((await destino(() => actions.dollarRateAction(form({ rate: 'caro' })))).startsWith('/panel?error=')).toBe(true);
    expect(await destino(() => actions.dollarRateAction(form({ rate: '4.200' })))).toBe('/panel');
    expect((await getDemoSnapshot()).fx.copPerUsdt).toBe('4200.00');
  });
});

describe('metas', () => {
  it('crear una meta vuelve a /metas y la deja creada; con datos malos explica el error', async () => {
    expect(await destino(() => actions.createGoalAction(form({ name: 'Moto', target: '4.000.000', deadline: '2027-06-30' })))).toBe('/metas');
    expect(getOrchestrator().getGoals(FRANCISCO_ID).map((g) => g.name)).toContain('Moto');
    const url = await destino(() => actions.createGoalAction(form({ name: 'Moto 2', target: 'mucho' })));
    expect(decodeURIComponent(url)).toContain('/metas?error=El objetivo va en números, por ejemplo');
  });
  it('mover entre sobres inexistentes da error en /metas', async () => {
    const url = await destino(() => actions.moveToGoalAction(form({ fromId: 'x', toId: 'y' })));
    expect(decodeURIComponent(url)).toBe('/metas?error=No encontré ese sobre');
  });
});

describe('rejectProposalAction', () => {
  const draft: ProposalDraft = {
    userId: FRANCISCO_ID,
    ruleType: 'idle_balance',
    action: 'convert',
    amount: { amount: '450000.00', currency: 'COLt' },
    to: { currency: 'USDT' },
    inputs: {},
    calculation: 'prueba',
    balanceAfter: { amount: '1000000.00', currency: 'COLt' },
    idemKey: 'francisco:idle_balance:prueba-rechazar',
  };
  it('rechaza esa propuesta, lo cuenta en el chat y la segunda vez explica que ya no está pendiente', async () => {
    const p = getOrchestrator().createProposal(draft)!;
    expect(await destino(() => actions.rejectProposalAction(form({ proposalId: p.id })))).toBe('/panel');
    expect(getOrchestrator().listLog(FRANCISCO_ID)[0].proposal.status).toBe('rejected');
    expect(getNotifier().list(FRANCISCO_ID).at(-1)?.text).toContain('rechazaste la propuesta de $450.000');
    const again = await destino(() => actions.rejectProposalAction(form({ proposalId: p.id })));
    expect(decodeURIComponent(again)).toContain('ya no está esperando respuesta');
  });
});

describe('resetAction', () => {
  it('vuelve todo al inicio', async () => {
    await destino(() => actions.simulateAction(form({ kind: 'expense', amount: '1000', currency: 'COLt' })));
    expect(await destino(() => actions.resetAction())).toBe('/panel');
    expect(await colt()).toBe('1450000.00');
  });
});

describe('simulateAction en dólares', () => {
  it('un ingreso de 10.50 dólares suma 10,50 y no 1.050', async () => {
    const { getBeloMock, FRANCISCO_ID } = await import('@/lib/belo');
    const usdt = async () => (await getBeloMock().getBalances(FRANCISCO_ID)).find((b) => b.currency === 'USDT')!.available;
    const antes = await usdt();
    await destino(() => actions.simulateAction(form({ kind: 'income', amount: '10.50', currency: 'USDT' })));
    expect((Number(await usdt()) - Number(antes)).toFixed(2)).toBe('10.50');
  });
  it('un gasto de 10,50 dólares con coma también funciona', async () => {
    const { getBeloMock, FRANCISCO_ID } = await import('@/lib/belo');
    const usdt = async () => (await getBeloMock().getBalances(FRANCISCO_ID)).find((b) => b.currency === 'USDT')!.available;
    const antes = await usdt();
    const url = await destino(() => actions.simulateAction(form({ kind: 'expense', amount: '10,50', currency: 'USDT' })));
    expect(url).toBe('/panel');
    expect((Number(antes) - Number(await usdt())).toFixed(2)).toBe('10.50');
  });
});
