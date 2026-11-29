// Issue #10: el orquestador sobrevive a un cambio de instancia (como en Vercel), y #13: bitácora.
import { beforeEach, describe, expect, it } from 'vitest';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator, resetOrchestrator } from './index';
import { MemoryStore } from './store';

// Simula otra instancia: borra todo lo que vive en memoria del proceso
function wipeMemory() {
  const g = globalThis as Record<string, unknown>;
  delete g.beloMock;
  delete g.demoClockMs;
  delete g.demoWatcher;
  delete g.orchestratorShared;
}

const draft: ProposalDraft = {
  userId: FRANCISCO_ID,
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: {},
  calculation: '1.200.000 - 300.000 = 900.000 × 50% = 450.000',
  balanceAfter: { amount: '1000000.00', currency: 'COLt' },
  idemKey: 'francisco:idle_balance:2026-11-28',
};

describe('issue #10 estado compartido', () => {
  beforeEach(wipeMemory);

  it('una propuesta creada en una instancia se aprueba en otra y la meta avanza', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => {
      getOrchestrator().createProposal(draft);
    }, storage);

    wipeMemory();
    const answer = await withDemoState(() => getOrchestrator().answerProposal(FRANCISCO_ID, 1), storage);
    expect(answer.kind).toBe('awaiting_approval');
    if (answer.kind !== 'awaiting_approval') return;
    const ref = answer.operation.beloRef;

    wipeMemory();
    const code = await withDemoState(async () => getBeloMock().getApprovalCode(ref)!, storage);
    wipeMemory();
    const res = await withDemoState(() => getOrchestrator().approveOperation(ref, code), storage);
    expect(res).toMatchObject({ ok: true, operation: { status: 'success' } });

    wipeMemory();
    const goals = await withDemoState(async () => getOrchestrator().getGoals(FRANCISCO_ID), storage);
    expect(goals.find((g) => g.name === 'Viaje')).toMatchObject({ saved: '1380000.00', percent: 46 });
  });

  it('no duplica la propuesta en otra instancia (la llave también se guarda)', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => getOrchestrator().createProposal(draft), storage);
    wipeMemory();
    expect(await withDemoState(async () => getOrchestrator().createProposal(draft), storage)).toBeNull();
  });

  it('el reinicio dentro de withDemoState se guarda', async () => {
    const storage = memoryStorage();
    await withDemoState(async () => getOrchestrator().createProposal(draft), storage);
    await withDemoState(async () => resetOrchestrator(), storage);
    wipeMemory();
    expect(await withDemoState(async () => getOrchestrator().latestProposal(FRANCISCO_ID), storage)).toBeUndefined();
  });

  it('dump y load dejan el store igual', () => {
    const a = new MemoryStore();
    a.insertProposal({ ...draft, id: a.nextId('prop'), status: 'proposed', expiresAt: '2026-11-28T21:15:00.000Z' });
    a.markReminded('prop-001');
    const b = new MemoryStore();
    b.load(JSON.parse(JSON.stringify(a.dump())));
    expect(b.dump()).toEqual(a.dump());
    expect(b.hasIdemKey(draft.idemKey)).toBe(true);
    expect(b.markReminded('prop-001')).toBe(false);
    expect(b.nextId('prop')).toBe('prop-002');
  });
});

describe('issue #13 bitácora', () => {
  beforeEach(() => {
    wipeMemory();
    resetOrchestrator();
  });

  it('lista cada propuesta con su operación, más reciente primero', async () => {
    const orch = getOrchestrator();
    orch.createProposal({ ...draft, idemKey: 'a' });
    orch.createProposal({ ...draft, idemKey: 'b', amount: { amount: '10000.00', currency: 'COLt' } });
    await orch.answerProposal(FRANCISCO_ID, 1); // la b pasa a awaiting_approval con operación

    const log = orch.listLog(FRANCISCO_ID);
    expect(log.map((e) => e.proposal.idemKey)).toEqual(['b', 'a']);
    expect(log[0].operation).toMatchObject({ status: 'awaiting_approval' });
    expect(log[1].operation).toBeUndefined();
  });
});
