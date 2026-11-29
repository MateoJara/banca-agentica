// Borrar lo que Francisco creó: metas y recordatorios. Lo de la demo queda protegido.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Balance, BeloClient, Contact, Preview, TransferInput, Tx } from '@/lib/belo';
import type { Envelope } from '@/lib/engine/goals';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { Orchestrator, type MockApprover } from './orchestrator';
import { MemoryStore } from './store';

class FakeBelo implements BeloClient, MockApprover {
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
  async previewTransfer(_input: TransferInput): Promise<Preview> {
    throw new Error('no se usa');
  }
  async getTransaction(): Promise<Tx> {
    throw new Error('no se usa');
  }
  async approve() {
    return { ok: false as const, reason: 'not_found' as const };
  }
}

const seedEnvelopes = (): Envelope[] => [
  { id: 'env-viaje', name: 'Viaje', kind: 'goal', target: '3000000.00', balance: '930000.00', currency: 'COLt' },
  { id: 'env-redondeo', name: 'Redondeo', kind: 'round_up', target: null, balance: '0.00', currency: 'COLt' },
];

let store: MemoryStore;
let orch: Orchestrator;

beforeEach(() => {
  store = new MemoryStore();
  const belo = new FakeBelo();
  orch = new Orchestrator({ belo, approver: belo, store, now: () => '2026-11-28T16:00:00-05:00', initialEnvelopes: seedEnvelopes });
});

describe('borrar metas', () => {
  it('borra una meta creada por Francisco, por nombre o por id', () => {
    const moto = orch.addGoal('francisco', 'Moto', { amount: '4000000', currency: 'COLt' });
    expect(moto.ok).toBe(true);
    expect(orch.canRemoveGoal('francisco', 'env-moto')).toBe(true);
    const r = orch.removeGoal('francisco', 'la moto');
    expect(r).toMatchObject({ ok: true, goal: { name: 'Moto' } });
    expect(orch.envelopes('francisco').map((e) => e.id)).toEqual(['env-viaje', 'env-redondeo']);

    const created = orch.createGoal('francisco', { name: 'Bici', target: '800000' });
    if (!created.ok) throw new Error(created.error);
    expect(orch.removeGoal('francisco', created.goal.id).ok).toBe(true);
  });

  it('las metas y sobres de la demo no se borran', () => {
    expect(orch.canRemoveGoal('francisco', 'env-viaje')).toBe(false);
    expect(orch.canRemoveGoal('francisco', 'env-redondeo')).toBe(false);
    expect(orch.removeGoal('francisco', 'Viaje')).toEqual({ ok: false, reason: 'La meta Viaje viene con la demo y no se puede borrar' });
    expect(orch.envelopes('francisco')).toHaveLength(2);
  });

  it('no borra una meta con una propuesta pendiente que le abona', () => {
    orch.addGoal('francisco', 'Moto', { amount: '4000000', currency: 'COLt' });
    const draft: ProposalDraft = {
      userId: 'francisco',
      ruleType: 'idle_balance',
      action: 'convert',
      amount: { amount: '100000.00', currency: 'COLt' },
      to: { envelopeId: 'env-moto' },
      inputs: {},
      calculation: 'x',
      balanceAfter: { amount: '1100000.00', currency: 'COLt' },
      idemKey: 'francisco:moto:1',
    };
    expect(orch.createProposal(draft)).not.toBeNull();
    const r = orch.removeGoal('francisco', 'Moto');
    expect(r.ok).toBe(false);
    expect(orch.envelopes('francisco').some((e) => e.id === 'env-moto')).toBe(true);
  });

  it('una meta que no existe', () => {
    expect(orch.removeGoal('francisco', 'Yate')).toEqual({ ok: false, reason: 'No encontré una meta que se llame Yate' });
  });
});

describe('borrar recordatorios', () => {
  it('borra el recordatorio que creó Francisco, sin importar tildes ni mayúsculas', () => {
    orch.addBill('francisco', { name: 'Netflix', dueDay: 4 });
    orch.addBill('francisco', { name: 'Gimnasio', dueDay: 10 });
    expect(orch.removeBill('francisco', 'netflix')).toMatchObject({ ok: true, bill: { name: 'Netflix' } });
    expect(orch.customBills('francisco').map((b) => b.name)).toEqual(['Gimnasio']);
  });

  it('los pagos fijos de la demo no están entre los que se borran', () => {
    const r = orch.removeBill('francisco', 'Internet');
    expect(r.ok).toBe(false);
  });
});
