// Issue #9: eventos del vigía → reglas → propuesta en el orquestador → anuncio a Francisco.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Proposal, Rule, WatchEvent } from '@/contratos';
import type { Balance, BeloClient, Contact, Preview, Tx } from '@/lib/belo';
import { Orchestrator } from './orchestrator';
import { processWatchEvents, type PipelineDeps } from './pipeline';
import { MemoryStore } from './store';

const rules: Rule[] = [
  { id: 'r1', userId: 'francisco', type: 'idle_balance', params: { cushion: '300000', idleHours: '4', percent: '50' }, active: true },
  { id: 'r2', userId: 'francisco', type: 'round_up', params: { multiple: '10000', batchAt: '20:00' }, active: true },
  { id: 'r3', userId: 'francisco', type: 'payday', params: { percent: '10' }, active: true },
];

const tx = (id: string, amount: string, over: Partial<Tx> = {}): Tx => ({
  id,
  type: 'transfer',
  direction: 'out',
  amount: { amount, currency: 'COLt' },
  status: 'success',
  at: '2026-11-28T12:00:00-05:00',
  ...over,
});

class StubBelo implements BeloClient {
  balances: Balance[] = [{ currency: 'COLt', available: '1200000.00', yield: { rate: '0.14' }, earned: '0' }];
  txs: Tx[] = [tx('g1', '23400.00'), tx('g2', '8200.00'), tx('g3', '47000.00'), tx('swap1', '11111.00', { type: 'swap' })];
  async getBalances() {
    return structuredClone(this.balances);
  }
  async getFxRate() {
    return { copPerUsdt: '4000.00', avg30d: '3950.00', at: '2026-11-28T09:00:00-05:00' };
  }
  async listTransactions() {
    return structuredClone(this.txs);
  }
  async listContacts(): Promise<Contact[]> {
    return [];
  }
  async previewTransfer(): Promise<Preview> {
    throw new Error('no se usa aquí');
  }
  async getTransaction(): Promise<Tx> {
    throw new Error('no se usa aquí');
  }
}

let clock: string;
let announced: Proposal[];
let notes: string[];
let deps: PipelineDeps;

beforeEach(() => {
  clock = '2026-11-28T16:00:00-05:00';
  announced = [];
  notes = [];
  const belo = new StubBelo();
  deps = {
    orchestrator: new Orchestrator({ belo, approver: { approve: async () => ({ ok: false, reason: 'not_found' }) }, store: new MemoryStore(), now: () => clock }),
    belo,
    rules: () => rules,
    now: () => clock,
    announce: async (p) => announced.push(p),
    notify: async (_u, text) => notes.push(text),
  };
});

const idle: WatchEvent = { kind: 'idle_balance', available: { amount: '1200000.00', currency: 'COLt' }, idleSince: '2026-11-28T12:00:00-05:00' };

describe('issue #9 vigía → propuesta', () => {
  it('saldo ocioso: crea la propuesta y la anuncia', async () => {
    const r = await processWatchEvents('francisco', [idle], deps);
    expect(r.created).toHaveLength(1);
    expect(r.created[0]).toMatchObject({ ruleType: 'idle_balance', status: 'proposed', amount: { amount: '450000.00' } });
    expect(announced).toEqual(r.created);
  });

  it('el mismo evento dos veces no duplica ni vuelve a anunciar', async () => {
    await processWatchEvents('francisco', [idle], deps);
    const again = await processWatchEvents('francisco', [idle, idle], deps);
    expect(again.created).toHaveLength(0);
    expect(announced).toHaveLength(1);
  });

  it('lote de redondeo: suma los gastos del día y no cuenta las conversiones del agente', async () => {
    clock = '2026-11-28T20:00:00-05:00';
    const r = await processWatchEvents('francisco', [{ kind: 'round_up_batch', at: clock }], deps);
    expect(r.created[0]).toMatchObject({ ruleType: 'round_up', amount: { amount: '11400.00' } });
  });

  it('ingreso: propone apartar el % de la quincena', async () => {
    const r = await processWatchEvents(
      'francisco',
      [{ kind: 'income_detected', txId: 'in-1', amount: { amount: '1800000.00', currency: 'COLt' }, at: clock }],
      deps,
    );
    expect(r.created[0]).toMatchObject({ ruleType: 'payday', amount: { amount: '180000.00' } });
  });

  it('un gasto suelto no crea propuesta', async () => {
    const r = await processWatchEvents(
      'francisco',
      [{ kind: 'expense_detected', txId: 'g9', amount: { amount: '5000.00', currency: 'COLt' }, at: clock }],
      deps,
    );
    expect(r.created).toEqual([]);
  });

  it('sin la regla activa no propone', async () => {
    deps.rules = () => rules.map((r) => ({ ...r, active: false }));
    expect((await processWatchEvents('francisco', [idle], deps)).created).toEqual([]);
  });

  it('una regla inválida no frena los demás eventos ni los vencimientos', async () => {
    deps.rules = () => [
      { ...rules[0], params: { cushion: '300.000', idleHours: '4', percent: '50' } },
      rules[2],
    ];
    const r = await processWatchEvents(
      'francisco',
      [idle, { kind: 'income_detected', txId: 'in-1', amount: { amount: '1800000.00', currency: 'COLt' }, at: clock }],
      deps,
    );
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatch(/^idle_balance:/);
    expect(r.created.map((p) => p.ruleType)).toEqual(['payday']);
  });

  it('si el anuncio falla, la propuesta queda creada y se reporta', async () => {
    deps.announce = async () => {
      throw new Error('sin red');
    };
    const r = await processWatchEvents('francisco', [idle], deps);
    expect(r.created).toHaveLength(1);
    expect(r.errors[0]).toContain('sin red');
  });

  it('avisa a los 10 min y avisa cuando vence', async () => {
    await processWatchEvents('francisco', [idle], deps);
    clock = '2026-11-28T16:10:00-05:00';
    const r1 = await processWatchEvents('francisco', [], deps);
    expect(r1.reminded).toHaveLength(1);
    expect(notes[0]).toContain('Te quedan 5 min');
    clock = '2026-11-28T16:15:00-05:00';
    const r2 = await processWatchEvents('francisco', [], deps);
    expect(r2.expired).toHaveLength(1);
    expect(notes).toHaveLength(2);
  });
});
