// Metas, movimiento entre sobres, reenviar código y cancelar (diseño completo de los mockups).
import { beforeEach, describe, expect, it } from 'vitest';
import type { Balance, BeloClient, Contact, Preview, TransferInput, Tx } from '@/lib/belo';
import type { Envelope } from '@/lib/engine/goals';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { Orchestrator, type ApproveResult, type MockApprover } from './orchestrator';
import { MemoryStore } from './store';

const CODE = '123456';
class FakeBelo implements BeloClient, MockApprover {
  txs = new Map<string, Tx>();
  resends = 0;
  cancelled: string[] = [];
  async getBalances(): Promise<Balance[]> {
    return [{ currency: 'COLt', available: '1200000.00', yield: { rate: '0.14' }, earned: '0' }];
  }
  async getFxRate() {
    return { copPerUsdt: '4000.00', avg30d: '3950.00', at: '2026-11-28T09:00:00-05:00' };
  }
  async listTransactions(): Promise<Tx[]> {
    return [];
  }
  async listContacts(): Promise<Contact[]> {
    return [];
  }
  async previewTransfer(input: TransferInput): Promise<Preview> {
    const beloRef = 'ref-1';
    this.txs.set(beloRef, { id: beloRef, type: 'swap', direction: 'out', amount: input.amount, status: 'awaiting_approval', at: '2026-11-28T16:00:00-05:00' });
    return { beloRef, approvalUrl: '/aprobar/ref-1', expiresAt: '2026-11-28T16:15:00-05:00', fee: { amount: '0.00', currency: 'COLt' }, rate: '4000', debits: [input.amount] };
  }
  async getTransaction(ref: string): Promise<Tx> {
    return structuredClone(this.txs.get(ref)!);
  }
  async approve(_ref: string, code: string): Promise<ApproveResult> {
    return code === CODE ? { ok: true, tx: { ...this.txs.get('ref-1')!, status: 'success' } } : { ok: false, reason: 'bad_code' };
  }
  resend(_ref: string) {
    this.resends += 1;
    return this.resends > 3 ? ({ ok: false, reason: 'limit' } as const) : ({ ok: true, code: '654321', left: 3 - this.resends } as const);
  }
  cancel(ref: string) {
    this.cancelled.push(ref);
    return { ok: true };
  }
}

const draft: ProposalDraft = {
  userId: 'francisco',
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: {},
  calculation: 'x',
  balanceAfter: { amount: '750000.00', currency: 'COLt' },
  idemKey: 'francisco:idle_balance:2026-11-28',
};

const seedEnvelopes = (): Envelope[] => [
  { id: 'env-viaje', name: 'Viaje', kind: 'goal', target: '3000000.00', balance: '930000.00', currency: 'COLt' },
  { id: 'env-redondeo', name: 'Redondeo', kind: 'round_up', target: null, balance: '184200.00', currency: 'COLt' },
];

let clock: string;
let belo: FakeBelo;
let store: MemoryStore;
let orch: Orchestrator;

beforeEach(() => {
  clock = '2026-11-28T16:00:00-05:00';
  belo = new FakeBelo();
  store = new MemoryStore();
  orch = new Orchestrator({ belo, approver: belo, store, now: () => clock, initialEnvelopes: seedEnvelopes });
});

describe('createGoal', () => {
  it('crea una meta nueva en 0 con su fecha y la deja en getGoals', () => {
    const r = orch.createGoal('francisco', { name: 'Moto', target: '4000000', deadline: '2027-06-30' });
    expect(r).toMatchObject({ ok: true, goal: { kind: 'goal', balance: '0.00', target: '4000000.00', deadline: '2027-06-30' } });
    const goals = orch.getGoals('francisco');
    expect(goals.map((g) => g.name)).toEqual(['Viaje', 'Moto']);
    expect(goals[1]).toMatchObject({ percent: 0, deadline: '2027-06-30' });
  });
  it('rechaza nombre repetido, objetivo con puntos y fecha pasada', () => {
    expect(orch.createGoal('francisco', { name: 'viaje', target: '1000000' })).toMatchObject({ ok: false });
    expect(orch.createGoal('francisco', { name: 'Moto', target: '4.000.000' })).toMatchObject({ ok: false });
    expect(orch.createGoal('francisco', { name: 'Moto', target: '4000000', deadline: '2026-01-01' })).toMatchObject({ ok: false });
    expect(orch.getGoals('francisco')).toHaveLength(1);
  });
});

describe('moveBetweenEnvelopes', () => {
  it('pasa todo el sobre de redondeo al viaje y queda en la bitácora sin tocar Belo', async () => {
    const r = await orch.moveBetweenEnvelopes('francisco', { fromId: 'env-redondeo', toId: 'env-viaje' });
    expect(r.ok).toBe(true);
    const byId = Object.fromEntries(orch.envelopes('francisco').map((e) => [e.id, e.balance]));
    expect(byId).toEqual({ 'env-viaje': '1114200.00', 'env-redondeo': '0.00' });
    const log = orch.listLog('francisco');
    expect(log).toHaveLength(1);
    expect(log[0].proposal).toMatchObject({ action: 'envelope_only', ruleType: 'manual_transfer', status: 'success' });
    expect(log[0].operation?.status).toBe('success');
    expect(belo.txs.size).toBe(0);
  });
  it('un monto parcial mueve solo eso; de más o inválido no mueve nada', async () => {
    expect((await orch.moveBetweenEnvelopes('francisco', { fromId: 'env-redondeo', toId: 'env-viaje', amount: '4200' })).ok).toBe(true);
    expect(orch.envelopes('francisco').find((e) => e.id === 'env-redondeo')!.balance).toBe('180000.00');
    for (const amount of ['999999999', '-5', 'abc', '0']) {
      expect(await orch.moveBetweenEnvelopes('francisco', { fromId: 'env-redondeo', toId: 'env-viaje', amount })).toMatchObject({ ok: false });
    }
    expect(orch.envelopes('francisco').find((e) => e.id === 'env-redondeo')!.balance).toBe('180000.00');
  });
  it('mismo sobre o sobre inexistente falla', async () => {
    expect(await orch.moveBetweenEnvelopes('francisco', { fromId: 'env-viaje', toId: 'env-viaje' })).toMatchObject({ ok: false });
    expect(await orch.moveBetweenEnvelopes('francisco', { fromId: 'nada', toId: 'env-viaje' })).toMatchObject({ ok: false });
  });
});

describe('cancelar y reenviar código', () => {
  async function awaiting() {
    const p = orch.createProposal(draft)!;
    const res = await orch.answerProposal('francisco', 1);
    expect(res.kind).toBe('awaiting_approval');
    return { p, ref: 'ref-1' };
  }

  it('cancelar deja la operación y la propuesta en rejected, sin mover plata', async () => {
    const { p, ref } = await awaiting();
    const r = orch.cancelOperation(ref);
    expect(r).toMatchObject({ ok: true, operation: { status: 'rejected' }, proposal: { status: 'rejected' } });
    expect(belo.cancelled).toEqual([ref]);
    expect(store.getProposal(p.id)!.status).toBe('rejected');
    // ya cancelada: no se puede aprobar ni cancelar otra vez
    expect(await orch.approveOperation(ref, CODE)).toMatchObject({ ok: false, reason: 'already_done' });
    expect(orch.cancelOperation(ref)).toMatchObject({ ok: false, reason: 'already_done' });
  });
  it('cancelar vencida marca expired', async () => {
    const { ref } = await awaiting();
    clock = '2026-11-28T17:00:00-05:00';
    expect(orch.cancelOperation(ref)).toMatchObject({ ok: false, reason: 'expired' });
  });
  it('referencia que no existe', () => {
    expect(orch.cancelOperation('nada')).toMatchObject({ ok: false, reason: 'not_found' });
    expect(orch.resendCode('nada')).toMatchObject({ ok: false, reason: 'not_found' });
  });
  it('reenviar devuelve el código nuevo y respeta el límite', async () => {
    const { ref } = await awaiting();
    expect(orch.resendCode(ref)).toEqual({ ok: true, code: '654321', left: 2 });
    orch.resendCode(ref);
    orch.resendCode(ref);
    expect(orch.resendCode(ref)).toEqual({ ok: false, reason: 'limit' });
  });
  it('no se reenvía código de una operación ya cancelada', async () => {
    const { ref } = await awaiting();
    orch.cancelOperation(ref);
    expect(orch.resendCode(ref)).toMatchObject({ ok: false, reason: 'already_done' });
  });
});
