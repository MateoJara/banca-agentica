// H-20 Orquestador: propuesta → "1" → preview en Belo → aprobación con código → resultado.
// Es el único módulo que mueve plata, y solo a través de BeloClient. La IA nunca llega aquí.
import type { Command, Operation, OpStatus, Proposal, Rule } from '@/contratos';
import type { Balance, BeloClient, Contact, Tx } from '@/lib/belo';
import { parseNewBill, type Bill } from '@/lib/engine/bills';
import { buildSendDraft, buildSplitDraft, resolveContact } from '@/lib/engine/transfers';
import { applyCaps, capLimitsFromRules, capRoom, copValue, sumMoved, type MovedItem } from '@/lib/engine/caps';
import { creditEnvelope, envelopeFor, goalsProgress, type Envelope, type GoalProgress } from '@/lib/engine/goals';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { toDecimal } from '@/lib/engine/money';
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
export interface MockApprover {
  approve(ref: string, code: string): Promise<ApproveResult>;
}

export type OrchestratorDeps = {
  belo: BeloClient;
  approver: MockApprover;
  store: OrchestratorStore;
  now: () => string; // reloj simulado, ISO 8601
  getCapRules?: (userId: string) => Rule[]; // reglas daily_cap / monthly_cap; sin ellas, topes por defecto
  initialEnvelopes?: (userId: string) => Envelope[]; // sobres y metas al arrancar (seed de Laura)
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
  | { kind: 'proposed'; proposal: Proposal } // anunciar con announceProposal, igual que las reglas
  | { kind: 'contact_none'; query: string }
  | { kind: 'contact_ambiguous'; options: Contact[] }
  | { kind: 'insufficient' } // no alcanza el saldo
  | { kind: 'duplicate' } // mismo pedido en el mismo minuto
  | { kind: 'capped'; room: string } // los topes no dejan espacio
  | { kind: 'invalid'; reason: string }; // p. ej. "divide entre 1" o un total en cero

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

  // H-36 Pedido de Laura por el chat: resuelve el contacto, arma la transferencia por belotag y la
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
      // Lo que Laura escribió no tiene sentido como pago: se le explica, no se cae el chat
      return { kind: 'invalid', reason: e instanceof Error ? e.message : String(e) };
    }
    if (!draft) return { kind: 'insufficient' };
    if (store.hasIdemKey(draft.idemKey)) return { kind: 'duplicate' };

    // Un pedido directo no se recorta en silencio: si no cabe en los topes, se dice
    const room = capRoom(this.capLimits(userId), this.moved(userId));
    if (toDecimal(draft.amount.amount).gt(room.amount)) return { kind: 'capped', room: room.amount.toFixed(2) };

    const proposal = this.createProposal(draft);
    return proposal ? { kind: 'proposed', proposal } : { kind: 'duplicate' };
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
  getGoals(userId: string): GoalProgress[] {
    return goalsProgress(this.envelopes(userId));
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
  supersedePending(userId: string): Proposal[] {
    const { store } = this.deps;
    const out: Proposal[] = [];
    for (const p of store.listProposals(userId)) {
      if (p.status !== 'proposed') continue;
      const expired = advance(p, 'expired');
      store.updateProposal(expired);
      out.push(expired);
    }
    return out;
  }

  // D15: recordatorio creado por Laura desde el chat. Si ya existe uno con el mismo nombre, se reemplaza.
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

  // Respuesta de Laura a la propuesta pendiente: 1 = sí, 2 = ahora no, 3 = no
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

    // D12: un sobre virtual no mueve plata, así que no pasa por Belo. El "1" de Laura es la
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

  // Lo llama la pantalla /aprobar del mock con el código que Laura recibió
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
