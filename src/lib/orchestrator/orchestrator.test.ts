// Casos de H-20 (docs/DOCUMENTO-MAESTRO.md, sección 5) con un Belo falso con las firmas pedidas a P1.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Balance, BeloClient, Contact, Preview, TransferInput, Tx } from '@/lib/belo';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { Orchestrator, type ApproveResult, type MockApprover } from './orchestrator';
import { MemoryStore } from './store';
import { transition } from './state-machine';

const CODE = '123456';

class FakeBelo implements BeloClient, MockApprover {
  previews: TransferInput[] = [];
  txs = new Map<string, Tx>();
  failPreview = false;
  balances: Balance[] = [
    { currency: 'COLt', available: '1200000.00', yield: { rate: '0.14' }, earned: '0' },
    { currency: 'USDT', available: '0.00', yield: { rate: '0.10' }, earned: '0' },
  ];

  async getBalances(): Promise<Balance[]> {
    return structuredClone(this.balances);
  }
  async getFxRate() {
    return { copPerUsdt: '4000.00', avg30d: '3950.00', at: '2026-11-28T09:00:00-05:00' };
  }
  async listTransactions(): Promise<Tx[]> {
    return [...this.txs.values()];
  }
  async listContacts(): Promise<Contact[]> {
    return [];
  }
  async previewTransfer(input: TransferInput): Promise<Preview> {
    if (this.failPreview) throw new Error('Belo no responde');
    this.previews.push(input);
    const beloRef = `ref-${this.previews.length}`;
    this.txs.set(beloRef, {
      id: beloRef,
      type: 'swap',
      direction: 'out',
      amount: input.amount,
      status: 'awaiting_approval',
      at: '2026-11-28T16:00:00-05:00',
    });
    return {
      beloRef,
      approvalUrl: `/aprobar/${beloRef}`,
      expiresAt: '2026-11-28T16:15:00-05:00',
      fee: { amount: '0.00', currency: 'COLt' },
      rate: '4000',
      debits: [input.amount],
    };
  }
  async getTransaction(ref: string): Promise<Tx> {
    return structuredClone(this.txs.get(ref)!);
  }
  async approve(ref: string, code: string): Promise<ApproveResult> {
    const tx = this.txs.get(ref);
    if (!tx) return { ok: false, reason: 'not_found' };
    if (code !== CODE) return { ok: false, reason: 'bad_code' };
    tx.status = 'success';
    this.balances[0].available = '750000.00';
    this.balances[1].available = '112.50';
    return { ok: true, tx: structuredClone(tx) };
  }
}

const draft: ProposalDraft = {
  userId: 'francisco',
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: { balance: '1200000.00', cushion: '300000.00' },
  calculation: '1.200.000 - 300.000 = 900.000 × 50% = 450.000',
  balanceAfter: { amount: '750000.00', currency: 'COLt' },
  idemKey: 'francisco:idle_balance:2026-11-28',
};

let clock: string;
let belo: FakeBelo;
let store: MemoryStore;
let orch: Orchestrator;

beforeEach(() => {
  clock = '2026-11-28T16:00:00-05:00';
  belo = new FakeBelo();
  store = new MemoryStore();
  orch = new Orchestrator({ belo, approver: belo, store, now: () => clock });
});

describe('H-20 propuesta y aprobación', () => {
  it('aprobación feliz: "1" crea el preview y el código correcto la lleva a success', async () => {
    const p = orch.createProposal(draft)!;
    expect(p.status).toBe('proposed');

    const answer = await orch.answerProposal('francisco', 1);
    expect(answer.kind).toBe('awaiting_approval');
    if (answer.kind !== 'awaiting_approval') return;
    expect(answer.operation.status).toBe('awaiting_approval');
    expect(answer.operation.approvalUrl).toBe('/aprobar/ref-1');
    expect(belo.previews[0]).toMatchObject({ kind: 'convert', amount: draft.amount, idemKey: draft.idemKey });

    const res = await orch.approveOperation('ref-1', CODE);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.operation.status).toBe('success');
    expect(res.proposal.status).toBe('success');
    expect(res.balances[0].available).toBe('750000.00');
  });

  it('rechazo: "3" marca rejected y no llama a Belo', async () => {
    orch.createProposal(draft);
    const answer = await orch.answerProposal('francisco', 3);
    expect(answer.kind).toBe('rejected');
    expect(store.listProposals('francisco')[0].status).toBe('rejected');
    expect(belo.previews).toHaveLength(0);
  });

  it('código incorrecto: sigue en awaiting_approval', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 1);
    const res = await orch.approveOperation('ref-1', '000000');
    expect(res).toEqual({ ok: false, reason: 'bad_code' });
    expect(store.getOperationByRef('ref-1')!.status).toBe('awaiting_approval');
    expect(store.listProposals('francisco')[0].status).toBe('awaiting_approval');
  });

  it('transición inválida: un pending tardío no cambia un success', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 1);
    await orch.approveOperation('ref-1', CODE);
    const op = orch.applyStatus(store.getOperationByRef('ref-1')!, 'pending');
    expect(op.status).toBe('success');
    expect(store.listProposals('francisco')[0].status).toBe('success');
  });
});

describe('H-20 bordes', () => {
  it('no duplica propuestas con la misma idemKey', () => {
    expect(orch.createProposal(draft)).not.toBeNull();
    expect(orch.createProposal(draft)).toBeNull();
    expect(store.listProposals('francisco')).toHaveLength(1);
  });

  it('sin propuesta pendiente responde no_pending', async () => {
    expect((await orch.answerProposal('francisco', 1)).kind).toBe('no_pending');
  });

  it('"2" deja la propuesta pendiente', async () => {
    orch.createProposal(draft);
    expect((await orch.answerProposal('francisco', 2)).kind).toBe('postponed');
    expect(store.listProposals('francisco')[0].status).toBe('proposed');
  });

  it('una propuesta vencida no se puede aceptar', async () => {
    orch.createProposal(draft);
    clock = '2026-11-28T16:15:00-05:00';
    expect((await orch.answerProposal('francisco', 1)).kind).toBe('expired');
    expect(store.listProposals('francisco')[0].status).toBe('expired');
    expect(belo.previews).toHaveLength(0);
  });

  it('si Belo falla al crear el preview, la propuesta sigue en proposed', async () => {
    orch.createProposal(draft);
    belo.failPreview = true;
    expect((await orch.answerProposal('francisco', 1)).kind).toBe('belo_error');
    expect(store.listProposals('francisco')[0].status).toBe('proposed');
  });

  it('no se aprueba dos veces ni después de vencer', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 1);
    clock = '2026-11-28T16:20:00-05:00';
    expect(await orch.approveOperation('ref-1', CODE)).toEqual({ ok: false, reason: 'expired' });
    expect(store.getOperationByRef('ref-1')!.status).toBe('expired');
    expect(await orch.approveOperation('ref-1', CODE)).toEqual({ ok: false, reason: 'already_done' });
  });

  it('tras el "1" el plazo para aprobar es el del preview de Belo', async () => {
    orch.createProposal(draft); // vence 16:15
    clock = '2026-11-28T16:14:00-05:00';
    const answer = await orch.answerProposal('francisco', 1);
    expect(answer.kind).toBe('awaiting_approval');
    // El preview falso vence 16:15; con el reloj en 16:14:30 todavía se puede aprobar
    clock = '2026-11-28T16:14:30-05:00';
    expect((await orch.approveOperation('ref-1', CODE)).ok).toBe(true);
    expect(store.listProposals('francisco')[0].expiresAt).toBe('2026-11-28T16:15:00-05:00');
  });

  it('referencia desconocida', async () => {
    expect(await orch.approveOperation('nope', CODE)).toEqual({ ok: false, reason: 'not_found' });
  });
});

describe('H-23 topes en el orquestador', () => {
  const other = (amount: string, idemKey: string): ProposalDraft => ({
    ...draft,
    amount: { amount, currency: 'COLt' },
    idemKey,
  });

  it('recorta al crear según lo que ya se movió hoy', async () => {
    orch.createProposal(other('800000.00', 'k1'));
    await orch.answerProposal('francisco', 1);
    await orch.approveOperation('ref-1', CODE);

    const p = orch.createProposal(draft)!; // 450.000 con 800.000 movidos y tope de 1.000.000
    expect(p.amount.amount).toBe('200000.00');
    expect(p.calculation).toContain('por el tope diario');
  });

  it('no crea propuesta si el tope ya está lleno', async () => {
    orch.createProposal(other('1000000.00', 'k1'));
    await orch.answerProposal('francisco', 1);
    expect(orch.createProposal(draft)).toBeNull();
    // La llave no se gasta: si mañana hay espacio se puede volver a proponer
    expect(store.hasIdemKey(draft.idemKey)).toBe(false);
  });

  it('usa los topes de las reglas de Francisco', () => {
    orch = new Orchestrator({
      belo,
      approver: belo,
      store,
      now: () => clock,
      getCapRules: () => [{ id: 'c', userId: 'francisco', type: 'daily_cap', params: { amount: '100000' }, active: true }],
    });
    expect(orch.createProposal(draft)!.amount.amount).toBe('100000.00');
  });

  it('al responder "1" bloquea si otra operación ya ocupó el tope', async () => {
    orch.createProposal(draft); // 450.000, cabe
    orch.createProposal(other('700000.00', 'k2')); // cabe sola
    expect((await orch.answerProposal('francisco', 1)).kind).toBe('awaiting_approval'); // la de 700.000

    const answer = await orch.answerProposal('francisco', 1); // la de 450.000: quedan 300.000
    expect(answer).toMatchObject({ kind: 'blocked', room: '300000.00' });
    expect(store.getProposal(answer.kind === 'blocked' ? answer.proposal.id : '')!.status).toBe('blocked');
    expect(belo.previews).toHaveLength(1);
  });

  it('las propuestas rechazadas no cuentan contra el tope', async () => {
    orch.createProposal(other('900000.00', 'k1'));
    await orch.answerProposal('francisco', 3);
    expect(orch.createProposal(draft)!.amount.amount).toBe('450000.00');
  });
});

describe('H-13 sobres en el orquestador', () => {
  const seedEnvelopes = () => [
    { id: 'env-viaje', name: 'Viaje', kind: 'goal' as const, target: '3000000.00', balance: '930000.00', currency: 'COLt' as const },
    { id: 'env-redondeo', name: 'Redondeo', kind: 'round_up' as const, target: null, balance: '0.00', currency: 'COLt' as const },
  ];

  beforeEach(() => {
    orch = new Orchestrator({ belo, approver: belo, store, now: () => clock, initialEnvelopes: seedEnvelopes });
  });

  it('metas: Viaje va en 31% al arrancar', () => {
    expect(orch.getGoals('francisco')).toEqual([
      { id: 'env-viaje', name: 'Viaje', saved: '930000.00', target: '3000000.00', percent: 31, currency: 'COLt' },
    ]);
  });

  it('al aprobar, lo apartado suma a la meta una sola vez', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 1);
    await orch.approveOperation('ref-1', CODE);
    expect(orch.getGoals('francisco')[0]).toMatchObject({ saved: '1380000.00', percent: 46 });

    // Un success repetido no vuelve a sumar
    orch.applyStatus(store.getOperationByRef('ref-1')!, 'success');
    expect(orch.getGoals('francisco')[0].saved).toBe('1380000.00');
  });

  it('rechazar no suma nada', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 3);
    expect(orch.getGoals('francisco')[0].saved).toBe('930000.00');
  });

  it('el reinicio vuelve a los sobres del seed', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 1);
    await orch.approveOperation('ref-1', CODE);
    store.reset();
    expect(orch.getGoals('francisco')[0].saved).toBe('930000.00');
  });
});

describe('H-22 vencimiento y aviso', () => {
  it('antes de los 10 min no avisa nada', () => {
    orch.createProposal(draft); // 16:00, vence 16:15
    clock = '2026-11-28T16:09:00-05:00';
    expect(orch.tick('francisco')).toEqual({ reminders: [], expired: [] });
  });

  it('a los 10 min avisa una sola vez cuántos minutos quedan', () => {
    const p = orch.createProposal(draft)!;
    clock = '2026-11-28T16:10:00-05:00';
    expect(orch.tick('francisco').reminders).toEqual([{ proposal: p, minutesLeft: 5 }]);
    clock = '2026-11-28T16:12:00-05:00';
    expect(orch.tick('francisco').reminders).toEqual([]);
  });

  it('a los 15 min vence, avisa una sola vez y ya no se puede aceptar', async () => {
    orch.createProposal(draft);
    clock = '2026-11-28T16:15:00-05:00';
    const first = orch.tick('francisco');
    expect(first.expired.map((p) => p.status)).toEqual(['expired']);
    expect(orch.tick('francisco').expired).toEqual([]);
    expect((await orch.answerProposal('francisco', 1)).kind).toBe('no_pending');
  });

  it('una operación esperando aprobación también vence', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 1); // el preview falso vence 16:15
    clock = '2026-11-28T16:16:00-05:00';
    expect(orch.tick('francisco').expired).toHaveLength(1);
    expect(store.getOperationByRef('ref-1')!.status).toBe('expired');
    expect(await orch.approveOperation('ref-1', CODE)).toEqual({ ok: false, reason: 'already_done' });
  });

  it('las propuestas ya respondidas no generan avisos', async () => {
    orch.createProposal(draft);
    await orch.answerProposal('francisco', 3);
    clock = '2026-11-28T16:20:00-05:00';
    expect(orch.tick('francisco')).toEqual({ reminders: [], expired: [] });
  });

  it('después del reinicio se puede volver a avisar', () => {
    orch.createProposal(draft);
    clock = '2026-11-28T16:10:00-05:00';
    orch.tick('francisco');
    store.reset();
    clock = '2026-11-28T16:00:00-05:00';
    orch.createProposal(draft);
    clock = '2026-11-28T16:10:00-05:00';
    expect(orch.tick('francisco').reminders).toHaveLength(1);
  });
});

describe('D12 sobres virtuales (redondeo en COLt)', () => {
  const sobre: ProposalDraft = {
    ...draft,
    ruleType: 'round_up',
    action: 'envelope_only',
    amount: { amount: '11400.00', currency: 'COLt' },
    to: undefined,
    balanceAfter: { amount: '1200000.00', currency: 'COLt' },
    idemKey: 'francisco:round_up:2026-11-28',
  };
  const envelopes = () => [
    { id: 'env-viaje', name: 'Viaje', kind: 'goal' as const, target: '3000000.00', balance: '930000.00', currency: 'COLt' as const },
    { id: 'env-redondeo', name: 'Redondeo', kind: 'round_up' as const, target: null, balance: '0.00', currency: 'COLt' as const },
  ];

  beforeEach(() => {
    orch = new Orchestrator({ belo, approver: belo, store, now: () => clock, initialEnvelopes: envelopes });
  });

  it('"1" lo completa sin pasar por Belo y suma al sobre de redondeo', async () => {
    orch.createProposal(sobre);
    const answer = await orch.answerProposal('francisco', 1);
    expect(answer).toMatchObject({ kind: 'envelope_done', proposal: { status: 'success' } });
    expect(belo.previews).toHaveLength(0);
    expect(orch.envelopes('francisco').find((e) => e.id === 'env-redondeo')!.balance).toBe('11400.00');
  });

  it('no cuenta contra los topes ni se recorta', async () => {
    // Tope diario casi lleno por una conversión real
    orch.createProposal({ ...draft, amount: { amount: '990000.00', currency: 'COLt' }, idemKey: 'k1' });
    await orch.answerProposal('francisco', 1);
    await orch.approveOperation('ref-1', CODE);

    const p = orch.createProposal(sobre)!;
    expect(p.amount.amount).toBe('11400.00');
    expect((await orch.answerProposal('francisco', 1)).kind).toBe('envelope_done');

    // Y el sobre no ocupó tope: una conversión de 10.000 todavía cabe
    expect(orch.createProposal({ ...draft, amount: { amount: '10000.00', currency: 'COLt' }, idemKey: 'k3' })!.amount.amount).toBe(
      '10000.00',
    );
  });

  it('"3" lo rechaza sin tocar el sobre', async () => {
    orch.createProposal(sobre);
    expect((await orch.answerProposal('francisco', 3)).kind).toBe('rejected');
    expect(orch.envelopes('francisco').find((e) => e.id === 'env-redondeo')!.balance).toBe('0.00');
  });
});

describe('H-36 transferencias pedidas por el chat', () => {
  beforeEach(() => {
    belo.listContacts = async () => [
      { id: 'ct-mama', name: 'Mamá', belotag: '@mama-francisco' },
      { id: 'ct-sofi', name: 'Sofi', belotag: '@sofi' },
    ];
  });

  const send = (amount: string, contact: string) =>
    ({ type: 'send', amount: { amount, currency: 'COLt' }, contact }) as const;

  it('"mándale 50 mil a mamá": propuesta por belotag que se aprueba con el flujo de siempre', async () => {
    const r = await orch.proposeTransfer('francisco', send('50000', 'mamá'));
    expect(r).toMatchObject({
      kind: 'proposed',
      proposal: { ruleType: 'manual_transfer', action: 'transfer_belotag', to: { belotag: '@mama-francisco' }, status: 'proposed' },
    });
    const answer = await orch.answerProposal('francisco', 1);
    expect(answer.kind).toBe('awaiting_approval');
    expect(belo.previews[0]).toMatchObject({ kind: 'transfer_belotag', to: { belotag: '@mama-francisco' } });
  });

  it('"divide 180 mil entre 4, pagó @sofi": 45.000 para Sofi', async () => {
    const r = await orch.proposeTransfer('francisco', {
      type: 'split',
      total: { amount: '180000', currency: 'COLt' },
      people: 4,
      payer: '@sofi',
    });
    expect(r).toMatchObject({ kind: 'proposed', proposal: { amount: { amount: '45000.00' }, to: { belotag: '@sofi' } } });
  });

  it('contacto que no existe o ambiguo', async () => {
    expect(await orch.proposeTransfer('francisco', send('50000', 'papá'))).toEqual({ kind: 'contact_none', query: 'papá' });
    belo.listContacts = async () => [
      { id: 'a', name: 'Sofi', belotag: '@sofi' },
      { id: 'b', name: 'Sofía', belotag: '@sofia-r' },
    ];
    expect((await orch.proposeTransfer('francisco', send('50000', 'sof'))).kind).toBe('contact_ambiguous');
  });

  it('"divide entre 1" o un total en cero se explican sin romper el chat', async () => {
    const split = (amount: string, people: number) =>
      orch.proposeTransfer('francisco', { type: 'split', total: { amount, currency: 'COLt' }, people, payer: '@sofi' });
    expect(await split('180000', 1)).toEqual({ kind: 'invalid', reason: 'Se divide entre 2 y 20 personas' });
    expect(await split('180000', 30)).toMatchObject({ kind: 'invalid' });
    expect(await split('0', 4)).toMatchObject({ kind: 'invalid', reason: 'El total debe ser mayor que cero' });
    expect(await orch.proposeTransfer('francisco', send('50.000', 'mamá'))).toMatchObject({ kind: 'invalid' });
  });

  it('no alcanza el saldo', async () => {
    expect(await orch.proposeTransfer('francisco', send('5000000', 'mamá'))).toEqual({ kind: 'insufficient' });
  });

  it('el mismo pedido dos veces en el mismo minuto no se duplica', async () => {
    await orch.proposeTransfer('francisco', send('50000', 'mamá'));
    expect(await orch.proposeTransfer('francisco', send('50000', 'mamá'))).toEqual({ kind: 'duplicate' });
  });

  it('si no cabe en los topes lo dice en vez de recortar', async () => {
    orch.createProposal({ ...draft, amount: { amount: '980000.00', currency: 'COLt' }, idemKey: 'k1' });
    await orch.answerProposal('francisco', 1);
    await orch.approveOperation('ref-1', CODE);
    expect(await orch.proposeTransfer('francisco', send('50000', 'mamá'))).toEqual({ kind: 'capped', room: '20000.00' });
  });
});

describe('máquina de estados', () => {
  it('solo avanza', () => {
    expect(transition('proposed', 'awaiting_approval')).toBe('awaiting_approval');
    expect(transition('awaiting_approval', 'pending')).toBe('pending');
    expect(transition('pending', 'success')).toBe('success');
    expect(transition('success', 'pending')).toBe('success');
    expect(transition('rejected', 'awaiting_approval')).toBe('rejected');
    expect(transition('proposed', 'success')).toBe('proposed');
  });
});
