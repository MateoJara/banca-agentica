// H-20 Orquestador: propuesta → "1" → preview en Belo → aprobación con código → resultado.
// Es el único módulo que mueve plata, y solo a través de BeloClient. La IA nunca llega aquí.
import type { Command, Currency, Money, Operation, OpStatus, Proposal, Rule } from '@/contratos';
import type { Balance, BeloClient, Contact, Tx } from '@/lib/belo';
import { parseNewBill, type Bill } from '@/lib/engine/bills';
import { buildSendDraft, buildSplitDraft, resolveContact } from '@/lib/engine/transfers';
import { applyCaps, capLimitsFromRules, capRoom, copValue, sumMoved, type MovedItem } from '@/lib/engine/caps';
import {
  creditEnvelope,
  envelopeFor,
  goalInputSchema,
  goalsProgress,
  isPositiveAmount,
  type Envelope,
  type GoalProgress,
} from '@/lib/engine/goals';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import Decimal from 'decimal.js';
import { buildConvertDraft, buildGoalDepositDraft } from '@/lib/engine/manual';
import { toAmountText, toDecimal } from '@/lib/engine/money';
import { canTransition, transition } from './state-machine';
import type { OrchestratorStore } from './store';

export const PROPOSAL_TTL_MS = 15 * 60_000;
// H-22: el aviso sale cuando quedan 5 min (a los 10 de los 15)
export const REMINDER_BEFORE_MS = 5 * 60_000;

export type TickResult = {
  reminders: { proposal: Proposal; minutesLeft: number }[]; // avisar: "te quedan N min"
  expired: Proposal[]; // avisar: "venció, no se movió nada"
};

// Lo que en Belo real pasa dentro de Belo (link + código por correo). En la demo lo hace el
// BeloMock; firmas pedidas a P1 en el issue para:belo de H-20.
export type ApproveResult =
  | { ok: true; tx: Tx }
  | { ok: false; reason: 'bad_code' | 'expired' | 'not_found' | 'already_done' };
export type ResendResult =
  | { ok: true; code: string; left: number }
  | { ok: false; reason: 'not_found' | 'already_done' | 'limit' };
export interface MockApprover {
  approve(ref: string, code: string): Promise<ApproveResult>;
  resend?(ref: string): ResendResult; // "Reenviar código"
  cancel?(ref: string): { ok: boolean }; // "Cancelar operación"
}

export type OrchestratorDeps = {
  belo: BeloClient;
  approver: MockApprover;
  store: OrchestratorStore;
  now: () => string; // reloj simulado, ISO 8601
  getCapRules?: (userId: string) => Rule[]; // reglas daily_cap / monthly_cap; sin ellas, topes por defecto
  initialEnvelopes?: (userId: string) => Envelope[]; // sobres y metas al arrancar (seed de Francisco)
  // Después de una transferencia aprobada, guarda el belotag en los contactos (si ya está, no hace nada)
  rememberContact?: (userId: string, contact: { name: string; belotag: string }) => void;
};

// Lo que ya cuenta contra los topes: lo aprobado y lo que está en camino de aprobarse
const COUNTS_AGAINST_CAPS: readonly OpStatus[] = ['awaiting_approval', 'pending', 'success'];

export type AnswerResult =
  | { kind: 'no_pending' }
  | { kind: 'awaiting_approval'; proposal: Proposal; operation: Operation }
  | { kind: 'rejected'; proposal: Proposal }
  | { kind: 'postponed'; proposal: Proposal }
  | { kind: 'expired'; proposal: Proposal }
  | { kind: 'blocked'; proposal: Proposal; room: string } // ya no cabe en los topes
  | { kind: 'envelope_done'; proposal: Proposal } // sobre virtual (D12): se apartó sin mover plata
  | { kind: 'belo_error'; proposal: Proposal; message: string };

// H-36 "divide…" y "mándale…": lo que resulta de pedir una transferencia por el chat (issue #15)
export type TransferCommand = Extract<Command, { type: 'split' | 'send' }>;
export type TransferResult =
  | { kind: 'proposed'; proposal: Proposal; superseded?: Proposal[] } // superseded: las que se dejaron de lado (se avisan)
  | { kind: 'contact_none'; query: string }
  | { kind: 'contact_ambiguous'; options: Contact[] }
  | { kind: 'insufficient' } // no alcanza el saldo
  | { kind: 'duplicate' } // mismo pedido en el mismo minuto
  | { kind: 'capped'; room: string } // los topes no dejan espacio
  | { kind: 'invalid'; reason: string }; // p. ej. "divide entre 1" o un total en cero

export type CancelResult =
  | { ok: true; operation: Operation; proposal: Proposal }
  | { ok: false; reason: 'not_found' | 'already_done' | 'expired' };

export type GoalResult = { ok: true; goal: Envelope } | { ok: false; error: string };
export type MoveResult = { ok: true; envelopes: Envelope[] } | { ok: false; error: string };

// Resultado de un pedido directo por el chat (cerebro v2)
export type ManualResult =
  | { kind: 'proposed'; proposal: Proposal; superseded?: Proposal[] } // superseded: las que se dejaron de lado
  | { kind: 'insufficient'; free?: Money } // free: lo libre que sí hay
  | { kind: 'wait_split' } // el reparto del pago espera respuesta: primero eso
  | { kind: 'duplicate' }
  | { kind: 'capped'; room: string }
  | { kind: 'invalid'; reason: string };

export type ApprovalResult =
  | { ok: true; operation: Operation; proposal: Proposal; balances: Balance[] }
  | { ok: false; reason: 'bad_code' | 'expired' | 'not_found' | 'already_done' | 'failed' };

// Mismo estado en la operación y en su propuesta, siempre por la máquina de estados
function advance<T extends { status: OpStatus }>(item: T, to: OpStatus): T {
  return { ...item, status: transition(item.status, to) };
}

export class Orchestrator {
  constructor(private deps: OrchestratorDeps) {}

  private nowMs(): number {
    return Date.parse(this.deps.now());
  }

  private isExpired(p: Proposal): boolean {
    return this.nowMs() >= Date.parse(p.expiresAt);
  }

  private capLimits(userId: string) {
    return capLimitsFromRules(this.deps.getCapRules?.(userId) ?? []);
  }

  // Lo movido hoy y en el mes: operaciones que cuentan, con el monto de su propuesta
  private moved(userId: string) {
    const { store } = this.deps;
    const items: MovedItem[] = [];
    for (const op of store.listOperations()) {
      if (!COUNTS_AGAINST_CAPS.includes(op.status)) continue;
      const p = store.getProposal(op.proposalId);
      // Los sobres virtuales no mueven plata: no cuentan contra los topes
      if (!p || p.userId !== userId || p.action === 'envelope_only') continue;
      // En pesos: una conversión desde dólares cuenta por su equivalente (D15)
      const value = copValue(p);
      if (value) items.push({ amount: { amount: value.toFixed(2), currency: 'COLt' }, at: op.updatedAt });
    }
    return sumMoved(items, this.deps.now());
  }

  // ¿Esta propuesta todavía cabe en los topes? Devuelve el espacio que queda si no cabe.
  private exceedsCaps(p: Proposal): string | null {
    if (p.action === 'envelope_only') return null; // no mueve plata
    const room = capRoom(this.capLimits(p.userId), this.moved(p.userId));
    // Sin equivalente en pesos no se puede validar el tope: se bloquea (ver applyCaps)
    const value = copValue(p);
    if (value === null) return '0.00';
    return value.gt(room.amount) ? room.amount.toFixed(2) : null;
  }

  private block(p: Proposal, room: string): AnswerResult {
    const blocked = advance(p, 'blocked');
    this.deps.store.updateProposal(blocked);
    return { kind: 'blocked', proposal: blocked, room };
  }

  // Guarda el borrador del motor, recortado a los topes (H-23). Devuelve null si ya hay una
  // propuesta con la misma idemKey o si los topes no dejan espacio.
  createProposal(input: ProposalDraft): Proposal | null {
    const { store } = this.deps;
    if (store.hasIdemKey(input.idemKey)) return null;
    // Los sobres virtuales (D12) no mueven plata: no se recortan por topes
    const draft =
      input.action === 'envelope_only' ? input : applyCaps(input, this.capLimits(input.userId), this.moved(input.userId));
    if (!draft) return null;
    const proposal: Proposal = {
      ...draft,
      id: store.nextId('prop'),
      status: 'proposed',
      expiresAt: new Date(this.nowMs() + PROPOSAL_TTL_MS).toISOString(),
    };
    return store.insertProposal(proposal) ? proposal : null;
  }

  // H-36 Pedido de Francisco por el chat: resuelve el contacto, arma la transferencia por belotag y la
  // deja como propuesta. Sigue el flujo de siempre: "1" → /aprobar → código, con topes.
  async proposeTransfer(userId: string, cmd: TransferCommand): Promise<TransferResult> {
    const { belo, store } = this.deps;
    const [contacts, balances] = await Promise.all([belo.listContacts(userId), belo.getBalances(userId)]);
    const query = cmd.type === 'split' ? cmd.payer : cmd.contact;
    const match = resolveContact(contacts, query);
    if (match.kind === 'none') return { kind: 'contact_none', query };
    if (match.kind === 'ambiguous') return { kind: 'contact_ambiguous', options: match.options };

    const colt = balances.find((b) => b.currency === 'COLt');
    const base = {
      userId,
      contact: match.contact,
      balance: { amount: colt?.available ?? '0.00', currency: 'COLt' as const },
      now: this.deps.now(),
    };
    let draft;
    try {
      draft =
        cmd.type === 'split'
          ? buildSplitDraft({ ...base, total: cmd.total, people: cmd.people })
          : buildSendDraft({ ...base, amount: cmd.amount });
    } catch (e) {
      // Lo que Francisco escribió no tiene sentido como pago: se le explica, no se cae el chat
      return { kind: 'invalid', reason: e instanceof Error ? e.message : String(e) };
    }
    if (!draft) return { kind: 'insufficient' };
    if (store.hasIdemKey(draft.idemKey)) return { kind: 'duplicate' };

    // Un pedido directo no se recorta en silencio: si no cabe en los topes, se dice
    const room = capRoom(this.capLimits(userId), this.moved(userId));
    if (toDecimal(draft.amount.amount).gt(room.amount)) return { kind: 'capped', room: room.amount.toFixed(2) };

    // El reparto del pago esperando respuesta va primero; si no, el nuevo pedido reemplaza al anterior
    if (this.pendingSplit(userId)) {
      return { kind: 'invalid', reason: 'Antes responde la propuesta de tu pago (*sí, adelante*, *después* o *no, gracias*)' };
    }
    const proposal = this.createProposal(draft);
    if (!proposal) return { kind: 'duplicate' };
    const superseded = this.supersedePending(userId, proposal.id);
    return { kind: 'proposed', proposal, superseded };
  }

  // --- Cerebro v2 (D15): pedidos directos por el chat. Mismos topes, estados y aprobación de siempre ---

  /** "Cambia 100 dólares a pesos" o "pasa 500 mil a dólares", con la tasa del momento. */
  async proposeConvert(userId: string, amount: Money, to: Currency): Promise<ManualResult> {
    const { belo, store } = this.deps;
    const [balances, fx] = await Promise.all([belo.getBalances(userId), belo.getFxRate(userId)]);
    if (this.pendingSplit(userId)) return { kind: 'wait_split' };
    const from = balances.find((b) => b.currency === amount.currency);
    // Solo lo libre: ni lo marcado en sobres de esa moneda ni el colchón (si son pesos) se cambia
    const free = this.freeBalance(userId, amount.currency, toDecimal(from?.available ?? '0'));
    let draft;
    try {
      draft = buildConvertDraft({
        userId,
        amount,
        to,
        balance: { amount: free.toFixed(2), currency: amount.currency },
        copPerUsdt: fx.copPerUsdt,
        avg30d: fx.avg30d,
        now: this.deps.now(),
      });
    } catch (e) {
      return { kind: 'invalid', reason: e instanceof Error ? e.message : String(e) };
    }
    if (!draft) return { kind: 'insufficient', free: { amount: free.toFixed(2), currency: amount.currency } };
    if (store.hasIdemKey(draft.idemKey)) return { kind: 'duplicate' };
    const room = capRoom(this.capLimits(userId), this.moved(userId));
    const value = copValue(draft);
    if (!value || value.gt(room.amount)) return { kind: 'capped', room: room.amount.toFixed(2) };
    return this.proposeReplacing(userId, draft);
  }

  // --- Ayudas de los pedidos directos ---

  /** El reparto del pago esperando respuesta: es lo más importante y no se reemplaza por otro pedido. */
  private pendingSplit(userId: string): Proposal | undefined {
    return this.deps.store.listProposals(userId).find((p) => p.status === 'proposed' && p.ruleType === 'income_split');
  }

  /** Saldo libre: el total menos lo marcado en sobres de esa moneda y, en pesos, menos el colchón. */
  private freeBalance(userId: string, currency: Currency, total: Decimal): Decimal {
    const marked = this.envelopes(userId)
      .filter((e) => e.currency === currency)
      .reduce((s, e) => s.plus(toDecimal(e.balance)), toDecimal('0'));
    const cushionText =
      currency === 'COLt'
        ? this.deps.getCapRules?.(userId).find((r) => r.type === 'idle_balance')?.params.cushion
        : undefined;
    const cushion = cushionText && /^\d+(\.\d{1,2})?$/.test(cushionText) ? toDecimal(cushionText) : toDecimal('0');
    const free = total.minus(marked).minus(cushion);
    return free.lt(0) ? toDecimal('0') : free;
  }

  /**
   * Crea la propuesta y, solo si se creó, deja vencidas las otras que esperaban respuesta (no movieron
   * nada). Así nunca hay dos esperando y un "sí" no queda ambiguo. Devuelve las que se dejaron de lado.
   */
  private proposeReplacing(userId: string, draft: ProposalDraft): ManualResult {
    const proposal = this.createProposal(draft);
    if (!proposal) return { kind: 'duplicate' };
    const superseded = this.supersedePending(userId, proposal.id);
    return { kind: 'proposed', proposal, superseded };
  }

  /** Meta nueva ("quiero ahorrar para un viaje de 2 millones"). No mueve plata: es un sobre virtual. */
  addGoal(userId: string, name: string, target: Money): { ok: true; goal: Envelope } | { ok: false; reason: string } {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || clean.length > 40) return { ok: false, reason: 'El nombre de la meta va entre 2 y 40 letras' };
    if (!/^\d+(\.\d{1,2})?$/.test(target.amount) || toDecimal(target.amount).lte(0)) {
      return { ok: false, reason: 'El valor de la meta debe ser mayor que cero' };
    }
    const list = this.envelopes(userId);
    const slug = clean
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    // Se compara por el id (sin tildes ni may\u00fasculas): "Viaj\u00e9" y "Viaje" ser\u00edan la misma meta
    if (list.some((e) => e.id === `env-${slug}` || e.name.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, reason: `Ya tienes una meta que se llama ${clean}` };
    }
    if (list.length >= 12) return { ok: false, reason: 'Ya tienes muchas metas; termina o borra una antes' };
    const goal: Envelope = {
      id: `env-${slug || this.deps.store.nextId('meta')}`,
      name: clean.replace(/^./, (c) => c.toUpperCase()),
      kind: 'goal',
      target: toDecimal(target.amount).toFixed(2),
      balance: '0.00',
      currency: target.currency,
    };
    this.deps.store.setEnvelopes(userId, [...list, goal]);
    return { ok: true, goal };
  }

  /** Busca una meta por nombre aproximado ("el viaje" → "Viaje a Cartagena"). */
  findGoal(userId: string, query: string): Envelope[] {
    const norm = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(la |el |mi |meta |la meta |de )+/g, '').trim();
    const q = norm(query);
    const goals = this.envelopes(userId).filter((e) => e.kind === 'goal');
    const exact = goals.filter((g) => norm(g.name) === q);
    if (exact.length) return exact;
    return goals.filter((g) => norm(g.name).includes(q) || q.includes(norm(g.name)));
  }

  /** "Aparta 200 mil para el viaje": abono a una meta con lo libre de esa moneda (sobre virtual). */
  async proposeGoalDeposit(userId: string, goal: Envelope, amount: Money): Promise<ManualResult> {
    const { belo, store } = this.deps;
    if (this.pendingSplit(userId)) return { kind: 'wait_split' };
    const balances = await belo.getBalances(userId);
    const total = toDecimal(balances.find((b) => b.currency === goal.currency)?.available ?? '0');
    // Lo libre: el saldo menos lo marcado en sobres de esa moneda y, en pesos, menos el colchón
    const free = this.freeBalance(userId, goal.currency, total);
    let draft;
    try {
      draft = buildGoalDepositDraft({
        userId,
        envelopeId: goal.id,
        envelopeName: goal.name,
        amount: { amount: toDecimal(amount.amount).toFixed(2), currency: goal.currency },
        available: { amount: free.toFixed(2), currency: goal.currency },
        now: this.deps.now(),
      });
    } catch (e) {
      return { kind: 'invalid', reason: e instanceof Error ? e.message : String(e) };
    }
    if (!draft) return { kind: 'insufficient', free: { amount: free.toFixed(2), currency: goal.currency } };
    if (store.hasIdemKey(draft.idemKey)) return { kind: 'duplicate' };
    return this.proposeReplacing(userId, draft);
  }

  existingIdemKeys(userId: string): Set<string> {
    return new Set(this.deps.store.listProposals(userId).map((p) => p.idemKey));
  }

  // H-13 Sobres de la persona; se cargan del seed la primera vez (y después de un reinicio)
  envelopes(userId: string): Envelope[] {
    const { store } = this.deps;
    let list = store.getEnvelopes(userId);
    if (!list) {
      list = this.deps.initialEnvelopes?.(userId) ?? [];
      store.setEnvelopes(userId, list);
    }
    return list;
  }

  // Para el comando "metas": nombre, ahorrado, objetivo y porcentaje de cada meta
  // Con `balances`, lo ahorrado en cada meta no pasa de lo que hay en Belo (#21)
  getGoals(userId: string, balances?: readonly Balance[]): GoalProgress[] {
    return goalsProgress(this.envelopes(userId), balances);
  }

  // Panel: "Rechazar" en una fila de la bitácora. A diferencia de answerProposal(3), rechaza la
  // propuesta que se eligió, no la más reciente.
  rejectProposal(userId: string, proposalId: string): { ok: true; proposal: Proposal } | { ok: false; reason: string } {
    const { store } = this.deps;
    const p = store.getProposal(proposalId);
    if (!p || p.userId !== userId) return { ok: false, reason: 'No encontré esa propuesta' };
    if (p.status !== 'proposed') return { ok: false, reason: 'Esa propuesta ya no está esperando respuesta' };
    if (this.isExpired(p)) {
      store.updateProposal(advance(p, 'expired'));
      return { ok: false, reason: 'Esa propuesta ya venció' };
    }
    const rejected = advance(p, 'rejected');
    store.updateProposal(rejected);
    return { ok: true, proposal: rejected };
  }

  // Panel: "Nueva meta". Un sobre de tipo meta con objetivo y fecha estimada opcional.
  createGoal(userId: string, input: unknown): GoalResult {
    const parsed = goalInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
    const { name, target, deadline } = parsed.data;
    const list = this.envelopes(userId);
    if (list.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: `Ya tienes un sobre que se llama ${name}` };
    }
    if (deadline && Date.parse(`${deadline}T23:59:59-05:00`) <= this.nowMs()) {
      return { ok: false, error: 'La fecha estimada ya pasó' };
    }
    const goal: Envelope = {
      id: this.deps.store.nextId('env'),
      name,
      kind: 'goal',
      target: toAmountText(toDecimal(target)),
      balance: '0.00',
      currency: 'COLt',
      ...(deadline ? { deadline } : {}),
    };
    this.deps.store.setEnvelopes(userId, [...list, goal]);
    return { ok: true, goal };
  }

  // Panel: "Transferir al viaje". Mueve plata virtual entre sobres (D12): no toca Belo, no pasa por
  // /aprobar ni cuenta contra los topes. Queda en la bitácora como un pedido de Francisco ya hecho.
  async moveBetweenEnvelopes(
    userId: string,
    move: { fromId: string; toId: string; amount?: string },
  ): Promise<MoveResult> {
    const { store, belo } = this.deps;
    const list = this.envelopes(userId);
    const from = list.find((e) => e.id === move.fromId);
    const to = list.find((e) => e.id === move.toId);
    if (!from || !to) return { ok: false, error: 'No encontré ese sobre' };
    if (from.id === to.id) return { ok: false, error: 'Elige dos sobres distintos' };
    if (from.currency !== to.currency) return { ok: false, error: 'Los sobres están en monedas distintas' };
    if (move.amount !== undefined && !isPositiveAmount(move.amount)) {
      return { ok: false, error: 'El monto debe ser mayor que cero, con máximo 2 decimales' };
    }
    const amount = move.amount === undefined ? toDecimal(from.balance) : toDecimal(move.amount);
    if (amount.lte(0)) return { ok: false, error: `El sobre ${from.name} no tiene plata para mover` };
    if (amount.gt(toDecimal(from.balance))) {
      return { ok: false, error: `El sobre ${from.name} no tiene tanto: solo hay ${from.balance}` };
    }

    const balances = await belo.getBalances(userId).catch(() => []);
    const account = balances.find((b) => b.currency === from.currency)?.available ?? '0.00';
    const text = toAmountText(amount);
    const proposalId = store.nextId('prop');
    const now = this.deps.now();
    const proposal: Proposal = {
      id: proposalId,
      userId,
      ruleType: 'manual_transfer',
      action: 'envelope_only',
      amount: { amount: text, currency: from.currency },
      to: { envelopeId: to.id },
      inputs: { desde: from.name, hacia: to.name },
      calculation: `Sobre ${from.name} → sobre ${to.name}: ${text}`,
      balanceAfter: { amount: account, currency: from.currency }, // la cuenta no cambia: es un movimiento virtual
      idemKey: `${userId}:envelope_move:${proposalId}`,
      status: 'success',
      expiresAt: now,
    };
    if (!store.insertProposal(proposal)) return { ok: false, error: 'No se pudo registrar el movimiento' };
    store.insertOperation({
      id: store.nextId('op'),
      proposalId,
      beloRef: `sobre-${proposalId}`,
      approvalUrl: '',
      status: 'success',
      updatedAt: now,
    });
    const updated = list.map((e) =>
      e.id === from.id
        ? { ...e, balance: toAmountText(toDecimal(e.balance).minus(amount)) }
        : e.id === to.id
          ? { ...e, balance: toAmountText(toDecimal(e.balance).plus(amount)) }
          : e,
    );
    store.setEnvelopes(userId, updated);
    return { ok: true, envelopes: updated };
  }

  // /aprobar: "Reenviar código". Belo manda uno nuevo al correo y el anterior deja de servir.
  resendCode(beloRef: string): ResendResult {
    const op = this.deps.store.getOperationByRef(beloRef);
    if (!op) return { ok: false, reason: 'not_found' };
    if (op.status !== 'awaiting_approval') return { ok: false, reason: 'already_done' };
    const proposal = this.deps.store.getProposal(op.proposalId);
    if (!proposal || this.isExpired(proposal)) return { ok: false, reason: 'already_done' };
    return this.deps.approver.resend?.(beloRef) ?? { ok: false, reason: 'not_found' };
  }

  // /aprobar: "Cancelar operación". Antes del código: no se movió plata, queda como rechazada.
  cancelOperation(beloRef: string): CancelResult {
    const { store, approver } = this.deps;
    const op = store.getOperationByRef(beloRef);
    if (!op) return { ok: false, reason: 'not_found' };
    if (op.status !== 'awaiting_approval') return { ok: false, reason: 'already_done' };
    const proposal = store.getProposal(op.proposalId);
    if (!proposal) return { ok: false, reason: 'not_found' };
    if (this.isExpired(proposal)) {
      this.applyStatus(op, 'expired');
      return { ok: false, reason: 'expired' };
    }
    approver.cancel?.(beloRef);
    const operation = this.applyStatus(op, 'rejected');
    return { ok: true, operation, proposal: store.getProposal(op.proposalId)! };
  }

  // Cuando una operación termina en success, lo apartado se suma a su sobre
  private creditFor(p: Proposal): void {
    const list = this.envelopes(p.userId);
    // D15: el reparto del pago abona a varios sobres a la vez (impuestos y ahorro)
    if (p.envelopes?.length) {
      this.deps.store.setEnvelopes(
        p.userId,
        list.map((e) => {
          const credits = p.envelopes!.filter((c) => c.envelopeId === e.id && c.amount.currency === e.currency);
          return credits.reduce((acc, c) => creditEnvelope(acc, c.amount), e);
        }),
      );
      return;
    }
    // Un envío por belotag (pago, "mándale…") no es ahorro: no suma a ninguna meta
    if (p.action === 'transfer_belotag') return;
    // Un cambio de moneda pedido por Francisco o por la alerta del dólar tampoco: solo cambia de moneda
    // (sin esto, cambiar dólares a pesos le sumaba esos dólares al sobre Ahorro)
    if (p.action === 'convert' && !p.to?.envelopeId && (p.ruleType === 'manual_transfer' || p.ruleType === 'fx_alert')) return;
    const target = envelopeFor(p, list);
    if (!target || target.currency !== p.amount.currency) return;
    this.deps.store.setEnvelopes(
      p.userId,
      list.map((e) => (e.id === target.id ? creditEnvelope(e, p.amount) : e)),
    );
  }

  // D15: true la primera vez que se pide una llave (p. ej. el resumen de una quincena); luego false.
  // Usa el mismo conjunto persistente de avisos del store, con un prefijo para no chocar con propuestas.
  // D15: deja vencidas las propuestas que esperan respuesta (no movieron nada) para que entre una más
  // importante, como el reparto del pago. Así nunca hay dos esperando y un "sí" no queda ambiguo.
  supersedePending(userId: string, exceptId?: string): Proposal[] {
    const { store } = this.deps;
    const out: Proposal[] = [];
    for (const p of store.listProposals(userId)) {
      if (p.status !== 'proposed' || p.id === exceptId) continue;
      const expired = advance(p, 'expired');
      store.updateProposal(expired);
      out.push(expired);
    }
    return out;
  }

  // D15: recordatorio creado por Francisco desde el chat. Si ya existe uno con el mismo nombre, se reemplaza.
  addBill(userId: string, input: unknown): Bill {
    const data = parseNewBill(input);
    const { store } = this.deps;
    const others = store.getBills(userId).filter((b) => b.name.toLowerCase() !== data.name.toLowerCase());
    const bill: Bill = {
      id: store.nextId('bill'),
      name: data.name,
      dueDay: data.dueDay,
      currency: data.amount?.currency ?? 'COLt',
      ...(data.amount ? { amount: data.amount.amount } : {}),
    };
    store.setBills(userId, [...others, bill]);
    return bill;
  }

  customBills(userId: string): Bill[] {
    return this.deps.store.getBills(userId);
  }

  // ---- Borrar lo que creó Francisco (metas y recordatorios). Lo que trae la demo no se borra: el reparto
  // del pago y el guion dependen de esos sobres, y desde D29 todos comparten el mismo Francisco ----

  /** ¿Esta meta la creó Francisco? (las del seed, como Ahorro y Viaje, quedan protegidas) */
  canRemoveGoal(userId: string, envelopeId: string): boolean {
    const goal = this.envelopes(userId).find((e) => e.id === envelopeId);
    if (!goal || goal.kind !== 'goal') return false;
    return !(this.deps.initialEnvelopes?.(userId) ?? []).some((e) => e.id === envelopeId);
  }

  /** Borra una meta por id o por nombre aproximado. No mueve plata: la meta es una etiqueta sobre el saldo. */
  removeGoal(userId: string, idOrName: string): { ok: true; goal: Envelope } | { ok: false; reason: string } {
    const list = this.envelopes(userId);
    const byId = list.find((e) => e.id === idOrName);
    const matches = byId ? [byId] : this.findGoal(userId, idOrName);
    if (matches.length === 0) return { ok: false, reason: `No encontré una meta que se llame ${idOrName}` };
    if (matches.length > 1) return { ok: false, reason: `Tengo varias metas parecidas (${matches.map((g) => g.name).join(', ')}). Dime el nombre completo` };
    const goal = matches[0];
    if (!this.canRemoveGoal(userId, goal.id)) {
      return { ok: false, reason: `La meta ${goal.name} viene con la demo y no se puede borrar` };
    }
    // Si una propuesta que espera respuesta va a abonarle, primero hay que responderla
    const busy = this.deps.store
      .listProposals(userId)
      .some(
        (p) =>
          (p.status === 'proposed' || p.status === 'awaiting_approval') &&
          (p.to?.envelopeId === goal.id || (p.envelopes ?? []).some((e) => e.envelopeId === goal.id)),
      );
    if (busy) return { ok: false, reason: `Hay una propuesta pendiente que abona a ${goal.name}. Respóndela o recházala antes de borrar la meta` };
    this.deps.store.setEnvelopes(userId, list.filter((e) => e.id !== goal.id));
    return { ok: true, goal };
  }

  /** Borra un recordatorio que creó Francisco ("recuérdame pagar Netflix el 4"), por nombre aproximado. */
  removeBill(userId: string, name: string): { ok: true; bill: Bill } | { ok: false; reason: string } {
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const q = norm(name);
    const bills = this.deps.store.getBills(userId);
    const exact = bills.filter((b) => norm(b.name) === q);
    const matches = exact.length ? exact : bills.filter((b) => norm(b.name).includes(q) || q.includes(norm(b.name)));
    if (matches.length === 0) {
      return { ok: false, reason: `No tienes un recordatorio que hayas creado que se llame ${name}. Los pagos fijos de la demo (arriendo e internet) no se borran` };
    }
    if (matches.length > 1) return { ok: false, reason: `Tengo varios recordatorios parecidos (${matches.map((b) => b.name).join(', ')}). Dime el nombre completo` };
    const bill = matches[0];
    this.deps.store.setBills(userId, bills.filter((b) => b.id !== bill.id));
    return { ok: true, bill };
  }

  markOnce(key: string): boolean {
    return this.deps.store.markReminded(`once:${key}`);
  }

  // H-22 Revisa vencimientos y avisos. No hay cron en Vercel Hobby: lo llaman el vigía o el panel
  // cada vez que corren (D9). Cada propuesta recibe como mucho un aviso y un vencimiento.
  tick(userId: string): TickResult {
    const { store } = this.deps;
    const now = this.nowMs();
    const result: TickResult = { reminders: [], expired: [] };

    for (const p of store.listProposals(userId)) {
      if (p.status !== 'proposed' && p.status !== 'awaiting_approval') continue;
      const expiresAt = Date.parse(p.expiresAt);

      if (now >= expiresAt) {
        if (p.status === 'proposed') {
          store.updateProposal(advance(p, 'expired'));
        } else {
          const op = store.getOperationByProposal(p.id);
          if (op) this.applyStatus(op, 'expired');
          else store.updateProposal(advance(p, 'expired'));
        }
        result.expired.push(store.getProposal(p.id)!);
      } else if (now >= expiresAt - REMINDER_BEFORE_MS && store.markReminded(p.id)) {
        result.reminders.push({ proposal: p, minutesLeft: Math.ceil((expiresAt - now) / 60_000) });
      }
    }
    return result;
  }

  // Para la pantalla /aprobar: la operación y su propuesta por la referencia de Belo. Solo lectura.
  findByRef(beloRef: string): { operation: Operation; proposal: Proposal } | undefined {
    const { store } = this.deps;
    const operation = store.getOperationByRef(beloRef);
    const proposal = operation && store.getProposal(operation.proposalId);
    return operation && proposal ? { operation, proposal } : undefined;
  }

  // Issue #13 (H-24): bitácora del panel, más reciente primero. Solo lectura.
  listLog(userId: string): { proposal: Proposal; operation?: Operation }[] {
    const { store } = this.deps;
    return store.listProposals(userId).map((proposal) => {
      const operation = store.getOperationByProposal(proposal.id);
      return operation ? { proposal, operation } : { proposal };
    });
  }

  // La propuesta más reciente, en cualquier estado (para "por qué")
  latestProposal(userId: string): Proposal | undefined {
    return this.deps.store.listProposals(userId)[0];
  }

  // La propuesta más reciente que espera respuesta. Si ya venció, la marca `expired`.
  pendingProposal(userId: string): Proposal | undefined {
    const { store } = this.deps;
    const p = store.listProposals(userId).find((x) => x.status === 'proposed');
    if (!p) return undefined;
    if (this.isExpired(p)) {
      store.updateProposal(advance(p, 'expired'));
      return undefined;
    }
    return p;
  }

  // Respuesta de Francisco a la propuesta pendiente: 1 = sí, 2 = ahora no, 3 = no
  async answerProposal(userId: string, option: 1 | 2 | 3): Promise<AnswerResult> {
    const { store, belo } = this.deps;
    const latest = store.listProposals(userId).find((x) => x.status === 'proposed');
    if (!latest) return { kind: 'no_pending' };
    if (this.isExpired(latest)) {
      const expired = advance(latest, 'expired');
      store.updateProposal(expired);
      return { kind: 'expired', proposal: expired };
    }

    if (option === 3) {
      const rejected = advance(latest, 'rejected');
      store.updateProposal(rejected);
      return { kind: 'rejected', proposal: rejected };
    }
    // "2" = más tarde (así lo muestra el menú de P3): sigue pendiente hasta que venza
    if (option === 2) return { kind: 'postponed', proposal: latest };

    // D12: un sobre virtual no mueve plata, así que no pasa por Belo. El "1" de Francisco es la
    // aprobación. Sigue los mismos estados (solo hacia adelante) y suma al sobre en success.
    if (latest.action === 'envelope_only') {
      const internal: Operation = {
        id: store.nextId('op'),
        proposalId: latest.id,
        beloRef: `sobre-${latest.id}`, // no es una referencia de Belo: no hubo operación en Belo
        approvalUrl: '',
        status: 'awaiting_approval',
        updatedAt: this.deps.now(),
      };
      store.insertOperation(internal);
      store.updateProposal(advance(latest, 'awaiting_approval'));
      this.applyStatus(this.applyStatus(internal, 'pending'), 'success');
      return { kind: 'envelope_done', proposal: store.getProposal(latest.id)! };
    }

    // H-23: otra operación pudo ocupar el tope desde que se creó la propuesta
    const roomBefore = this.exceedsCaps(latest);
    if (roomBefore !== null) return this.block(latest, roomBefore);

    let preview;
    try {
      preview = await belo.previewTransfer({
        userId,
        kind: latest.action,
        amount: latest.amount,
        to: { belotag: latest.to?.belotag, currency: latest.to?.currency },
        idemKey: latest.idemKey,
      });
    } catch (e) {
      // Sin preview no hay operación: la propuesta sigue en `proposed` para reintentar
      return { kind: 'belo_error', proposal: latest, message: e instanceof Error ? e.message : String(e) };
    }

    // Se vuelve a revisar después del await: dos "1" al tiempo no pueden pasar juntos el tope.
    // De aquí a insertOperation no hay await, así que nadie se cuela en medio.
    const current = store.getProposal(latest.id);
    if (!current || current.status !== 'proposed') {
      return { kind: 'belo_error', proposal: current ?? latest, message: 'La propuesta ya fue respondida' };
    }
    const roomAfter = this.exceedsCaps(current);
    if (roomAfter !== null) return this.block(current, roomAfter);

    const operation: Operation = {
      id: store.nextId('op'),
      proposalId: latest.id,
      beloRef: preview.beloRef,
      approvalUrl: preview.approvalUrl,
      status: 'awaiting_approval',
      updatedAt: this.deps.now(),
    };
    // Desde aquí manda el vencimiento de Belo (15 min desde el preview), no el de la propuesta
    const proposal = { ...advance(latest, 'awaiting_approval'), expiresAt: preview.expiresAt };
    store.insertOperation(operation);
    store.updateProposal(proposal);
    return { kind: 'awaiting_approval', proposal, operation };
  }

  // Lo llama la pantalla /aprobar del mock con el código que Francisco recibió
  /** A quien se le pagó queda en los contactos, con el nombre que traía la propuesta (contacto, pago fijo o factura). */
  private rememberContact(p: Proposal): void {
    const belotag = p.to?.belotag;
    if (p.action !== 'transfer_belotag' || !belotag || !this.deps.rememberContact) return;
    const name = p.inputs.contact ?? p.inputs.bill ?? p.inputs.issuer ?? belotag;
    try {
      this.deps.rememberContact(p.userId, { name, belotag });
    } catch {
      // Un belotag raro no tumba la aprobación: la plata ya se movió
    }
  }

  async approveOperation(beloRef: string, code: string): Promise<ApprovalResult> {
    const { store, approver, belo } = this.deps;
    const op = store.getOperationByRef(beloRef);
    if (!op) return { ok: false, reason: 'not_found' };
    if (op.status !== 'awaiting_approval') return { ok: false, reason: 'already_done' };

    const proposal = store.getProposal(op.proposalId);
    if (!proposal) return { ok: false, reason: 'not_found' };
    if (this.isExpired(proposal)) {
      this.applyStatus(op, 'expired');
      return { ok: false, reason: 'expired' };
    }

    const res = await approver.approve(beloRef, code);
    // Código malo u otro rechazo de Belo: no cambia nada, la pantalla muestra el error
    if (!res.ok) return { ok: false, reason: res.reason };

    let updated = this.applyStatus(op, 'pending');
    if (res.tx.status === 'success' || res.tx.status === 'failed') {
      updated = this.applyStatus(updated, res.tx.status);
    }
    if (updated.status === 'failed') return { ok: false, reason: 'failed' };
    if (updated.status === 'success') this.rememberContact(proposal);

    return {
      ok: true,
      operation: updated,
      proposal: store.getProposal(op.proposalId)!,
      balances: await belo.getBalances(proposal.userId),
    };
  }

  // Actualización de estado que llega de Belo (también tardías o repetidas). Solo avanza.
  applyStatus(op: Operation, to: OpStatus): Operation {
    const { store } = this.deps;
    const current = store.getOperationByRef(op.beloRef) ?? op;
    if (!canTransition(current.status, to)) return current;
    const next: Operation = { ...current, status: to, updatedAt: this.deps.now() };
    store.updateOperation(next);
    const proposal = store.getProposal(current.proposalId);
    if (proposal) {
      store.updateProposal(advance(proposal, to));
      // Solo una vez: canTransition ya garantizó que antes no estaba en success
      if (to === 'success') this.creditFor(proposal);
    }
    return next;
  }

  // Consulta a Belo el estado real de la operación (después de aprobar en Belo real)
  async syncOperation(beloRef: string): Promise<Operation | undefined> {
    const op = this.deps.store.getOperationByRef(beloRef);
    if (!op) return undefined;
    const tx = await this.deps.belo.getTransaction(beloRef);
    return this.applyStatus(op, tx.status);
  }
}
