// BeloMock: imita a Belo con estado en memoria del servidor.
// Flujo igual al MCP: preview (no mueve plata) → aprobación con código del "correo" → pending → success.
// Más adelante el estado pasa a Supabase (en Vercel la memoria no persiste entre invocaciones).
import { randomInt, randomUUID } from 'node:crypto';
import Decimal from 'decimal.js';
import type { Currency, Money } from '@/contratos';
import { INITIAL_FX, FRANCISCO_ID, franciscoInitialState, type MockBeloState } from './francisco';
import type { Balance, BeloClient, Contact, FxRate, Preview, TransferInput, Tx } from './types';

// Contactos que trae la demo: no se borran desde el chat
const SEED_CONTACT_IDS = new Set(franciscoInitialState().contacts.map((c) => c.id));

// Tasa inicial del mock: 1 USDT = 4.000 COLt (el panel la mueve). Sin comisiones (belotag no cobra en Belo real).
export const MOCK_COLT_PER_USDT = '4000';
export const PREVIEW_TTL_MS = 15 * 60_000;
// Las operaciones que crea el agente llevan este prefijo; el vigía no las cuenta como gastos de Francisco
export const AGENT_OP_PREFIX = 'op-';

// Movimiento hecho por fuera del agente (lo simula el panel de demo)
export type ExternalTxInput = {
  direction: 'in' | 'out';
  amount: Money;
  description: string;
  counterparty?: string;
  at: string;
};

export type ApproveResult =
  | { ok: true; tx: Tx }
  | { ok: false; reason: 'bad_code' | 'expired' | 'not_found' | 'already_done' };

// Operación creada por un preview, con su código de aprobación
type MockOperation = {
  userId: string;
  idemKey: string;
  input: TransferInput;
  preview: Preview;
  code: string;
  credit?: Money; // lo que entra en la otra moneda si es conversión
  tx: Tx;
  resends?: number; // veces que Francisco pidió el código de nuevo
};

export const MAX_CODE_RESENDS = 3;

export type ResendResult =
  | { ok: true; code: string; left: number }
  | { ok: false; reason: 'not_found' | 'already_done' | 'limit' };

export type BeloMockDump = {
  states: [string, MockBeloState][];
  ops: [string, MockOperation][];
};

const DECIMALS = 2;
const fmt = (d: Decimal) => d.toFixed(DECIMALS, Decimal.ROUND_DOWN);

export class BeloMock implements BeloClient {
  private states = new Map<string, MockBeloState>();
  private ops = new Map<string, MockOperation>(); // por beloRef
  private byIdemKey = new Map<string, string>(); // idemKey → beloRef

  // `now` permite usar el reloj simulado de la demo; por defecto, la hora real
  constructor(private now: () => string = () => new Date().toISOString()) {}

  private state(userId: string): MockBeloState {
    let s = this.states.get(userId);
    if (!s) {
      if (userId !== FRANCISCO_ID) throw new Error(`Usuario desconocido en el mock: ${userId}`);
      s = franciscoInitialState();
      this.states.set(userId, s);
    }
    return s;
  }

  private balance(userId: string, currency: Currency): Balance {
    const b = this.state(userId).balances.find((x) => x.currency === currency);
    if (!b) throw new Error(`Francisco no tiene saldo en ${currency}`);
    return b;
  }

  // --- Estado compartido (lib/db/demo-state): los Map no sobreviven a JSON, por eso se pasan a arreglos ---

  dumpState(): BeloMockDump {
    return structuredClone({ states: [...this.states], ops: [...this.ops] });
  }

  // undefined = arranque en frío: vuelve a los datos de Francisco
  loadState(dump: BeloMockDump | undefined): void {
    const d = structuredClone(dump ?? { states: [], ops: [] });
    this.states = new Map(d.states);
    this.ops = new Map(d.ops);
    this.byIdemKey = new Map(d.ops.map(([ref, op]) => [op.idemKey, ref]));
  }

  // Vuelve a los datos iniciales de Francisco y borra previews y operaciones (lo usa el panel de demo)
  reset(userId: string = FRANCISCO_ID): void {
    this.states.delete(userId);
    for (const [ref, op] of this.ops) {
      if (op.userId !== userId) continue;
      this.ops.delete(ref);
      this.byIdemKey.delete(op.idemKey);
    }
  }

  async getBalances(userId: string): Promise<Balance[]> {
    return structuredClone(this.state(userId).balances);
  }

  private fx(userId: string): FxRate {
    const s = this.state(userId);
    s.fx ??= { ...INITIAL_FX };
    return s.fx;
  }

  async getFxRate(userId: string): Promise<FxRate> {
    return structuredClone(this.fx(userId));
  }

  // Solo del mock: el panel de demo sube o baja el dólar. El promedio del mes no cambia.
  setFxRate(userId: string, copPerUsdt: string): FxRate {
    const rate = new Decimal(copPerUsdt);
    if (!rate.isFinite() || rate.lte(0)) throw new Error('La tasa debe ser mayor que cero');
    const fx = this.fx(userId);
    fx.copPerUsdt = fmt(rate);
    fx.at = this.now();
    return structuredClone(fx);
  }

  async listTransactions(userId: string, since?: string): Promise<Tx[]> {
    const txs = this.state(userId).transactions;
    const filtered = since ? txs.filter((t) => Date.parse(t.at) >= Date.parse(since)) : txs;
    return structuredClone(filtered);
  }

  async listContacts(userId: string): Promise<Contact[]> {
    return structuredClone(this.state(userId).contacts);
  }

  // Guardar un contacto desde el chat (P3): "guarda a @admin-cerezos como Edificio Los Cerezos". No mueve plata;
  // solo deja el belotag a mano para pagarle con la aprobación de siempre. Si el belotag ya está, no lo duplica.
  addContact(userId: string, input: { name: string; belotag: string }): { contact: Contact; created: boolean } {
    const belotag = input.belotag.trim().toLowerCase();
    if (!/^@[a-z0-9][a-z0-9._-]{1,30}$/.test(belotag)) throw new Error('Ese belotag no es válido');
    const name = input.name.replace(/\s+/g, ' ').trim().slice(0, 40) || belotag;
    const contacts = this.state(userId).contacts;
    const existing = contacts.find((c) => c.belotag.toLowerCase() === belotag);
    if (existing) return { contact: structuredClone(existing), created: false };
    const contact: Contact = { id: `ct-${randomUUID().slice(0, 8)}`, name, belotag };
    contacts.push(contact);
    return { contact: structuredClone(contact), created: true };
  }

  // Borrar un contacto que se guardó desde el chat ("borra a @sofi-nueva de mis contactos"). Los contactos que
  // trae la demo quedan protegidos: el guion y los pagos fijos les pagan. No mueve plata.
  removeContact(userId: string, query: string): { ok: true; contact: Contact } | { ok: false; reason: string } {
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const q = norm(query);
    const contacts = this.state(userId).contacts;
    const matches = contacts.filter((c) => norm(c.belotag) === q || norm(c.name) === q);
    if (matches.length === 0) return { ok: false, reason: `No tienes un contacto ${query}` };
    if (matches.length > 1) return { ok: false, reason: `Hay varios contactos que se llaman ${query}. Dime el belotag` };
    const contact = matches[0];
    if (SEED_CONTACT_IDS.has(contact.id)) return { ok: false, reason: `${contact.name} viene con la demo y no se puede borrar` };
    this.state(userId).contacts = contacts.filter((c) => c.id !== contact.id);
    return { ok: true, contact: structuredClone(contact) };
  }

  // Cotiza y deja la operación esperando aprobación. No mueve saldo.
  async previewTransfer(input: TransferInput): Promise<Preview> {
    // Idempotencia: la misma llave devuelve el mismo preview
    const existingRef = this.byIdemKey.get(input.idemKey);
    if (existingRef) return structuredClone(this.ops.get(existingRef)!.preview);

    const amount = new Decimal(input.amount.amount);
    if (!amount.isFinite() || amount.lte(0)) throw new Error('El monto debe ser mayor que cero');
    // Lo que se cotiza es exactamente lo que se debita: nada de decimales de más
    if (amount.decimalPlaces() > DECIMALS) throw new Error(`El monto admite máximo ${DECIMALS} decimales`);

    const from = this.balance(input.userId, input.amount.currency);
    if (amount.gt(from.available)) throw new Error(`Saldo insuficiente en ${input.amount.currency}`);

    let credit: Money | undefined;
    let rate: string | undefined;
    let counterparty: string | undefined;
    if (input.kind === 'convert') {
      const target = input.to.currency;
      if (!target || target === input.amount.currency) throw new Error('La conversión necesita otra moneda de destino');
      this.balance(input.userId, target); // valida que exista
      // La tasa del momento (el panel de demo la puede mover). `rate` = pesos por 1 USDT, siempre.
      const copPerUsdt = this.fx(input.userId).copPerUsdt;
      rate = copPerUsdt;
      const converted = target === 'USDT' ? amount.div(copPerUsdt) : amount.mul(copPerUsdt);
      credit = { amount: fmt(converted), currency: target };
      counterparty = target;
    } else {
      const tag = input.to.belotag;
      if (!tag || !tag.startsWith('@')) throw new Error('El belotag de destino debe empezar con @');
      counterparty = tag;
    }

    const at = this.now();
    const beloRef = `${AGENT_OP_PREFIX}${randomUUID().slice(0, 8)}`;
    const preview: Preview = {
      beloRef,
      approvalUrl: `/aprobar/${beloRef}`,
      expiresAt: new Date(Date.parse(at) + PREVIEW_TTL_MS).toISOString(),
      fee: { amount: '0.00', currency: input.amount.currency },
      rate,
      debits: [{ amount: fmt(amount), currency: input.amount.currency }],
    };
    const tx: Tx = {
      id: beloRef,
      type: input.kind === 'convert' ? 'swap' : 'transfer',
      direction: 'out',
      amount: { amount: fmt(amount), currency: input.amount.currency },
      counterparty,
      description: input.kind === 'convert' ? `Conversión a ${input.to.currency}` : `Envío a ${counterparty}`,
      status: 'awaiting_approval',
      at,
    };

    this.ops.set(beloRef, {
      userId: input.userId,
      idemKey: input.idemKey,
      input: structuredClone(input),
      preview,
      code: String(randomInt(0, 1_000_000)).padStart(6, '0'),
      credit,
      tx,
    });
    this.byIdemKey.set(input.idemKey, beloRef);
    return structuredClone(preview);
  }

  async getTransaction(ref: string): Promise<Tx> {
    const op = this.ops.get(ref);
    if (op) return structuredClone(op.tx);
    for (const s of this.states.values()) {
      const tx = s.transactions.find((t) => t.id === ref);
      if (tx) return structuredClone(tx);
    }
    throw new Error(`No existe la operación ${ref}`);
  }

  // Confirmar una cotización (belo_confirm_transfer o belo_confirm_swap). En Belo real la operación queda esperando que la persona
  // apruebe en la app o con el código; aquí ya quedó en awaiting_approval desde el preview, así que
  // confirmar solo devuelve su estado. Repetirlo es seguro.
  async confirm(ref: string): Promise<Tx> {
    const op = this.ops.get(ref);
    if (!op) throw new Error(`No existe la cotización ${ref}`);
    return structuredClone(op.tx);
  }

  // --- Solo del mock: en Belo real esto pasa dentro de Belo (link + código por correo) ---

  // Gasto o ingreso de Francisco por fuera del agente: mueve el saldo y queda en los movimientos
  addTransaction(userId: string, input: ExternalTxInput): Tx {
    const amount = new Decimal(input.amount.amount);
    if (!amount.isFinite() || amount.lte(0) || amount.decimalPlaces() > DECIMALS) {
      throw new Error('El monto debe ser mayor que cero y con máximo 2 decimales');
    }
    const bal = this.balance(userId, input.amount.currency);
    if (input.direction === 'out' && amount.gt(bal.available)) {
      throw new Error(`Saldo insuficiente en ${input.amount.currency}`);
    }
    bal.available = fmt(
      input.direction === 'out' ? new Decimal(bal.available).minus(amount) : new Decimal(bal.available).plus(amount),
    );
    const s = this.state(userId);
    const tx: Tx = {
      id: `sim-${String(s.transactions.length + 1).padStart(3, '0')}-${randomUUID().slice(0, 4)}`,
      type: 'transfer',
      direction: input.direction,
      amount: { amount: fmt(amount), currency: input.amount.currency },
      counterparty: input.counterparty,
      description: input.description,
      status: 'success',
      at: input.at,
    };
    s.transactions.push(tx);
    return structuredClone(tx);
  }

  // El código que Belo mandaría al correo; el panel lo muestra como "correo simulado"
  getApprovalCode(ref: string): string | undefined {
    return this.ops.get(ref)?.code;
  }

  // "Reenviar código": Belo manda uno nuevo y el anterior deja de servir. Máximo MAX_CODE_RESENDS veces.
  resendApprovalCode(ref: string): ResendResult {
    const op = this.ops.get(ref);
    if (!op) return { ok: false, reason: 'not_found' };
    if (op.tx.status !== 'awaiting_approval') return { ok: false, reason: 'already_done' };
    const used = op.resends ?? 0;
    if (used >= MAX_CODE_RESENDS) return { ok: false, reason: 'limit' };
    op.resends = used + 1;
    op.code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    return { ok: true, code: op.code, left: MAX_CODE_RESENDS - op.resends };
  }

  // "Cancelar operación": la persona se arrepiente antes de poner el código. No mueve plata.
  cancel(ref: string): { ok: boolean } {
    const op = this.ops.get(ref);
    if (!op || op.tx.status !== 'awaiting_approval') return { ok: false };
    op.tx.status = 'failed';
    op.tx.description = `${op.tx.description} (cancelada por la persona)`;
    this.state(op.userId).transactions.push(structuredClone(op.tx));
    return { ok: true };
  }

  async approve(ref: string, code: string): Promise<ApproveResult> {
    const op = this.ops.get(ref);
    if (!op) return { ok: false, reason: 'not_found' };
    if (op.tx.status !== 'awaiting_approval') return { ok: false, reason: 'already_done' };
    if (Date.parse(this.now()) > Date.parse(op.preview.expiresAt)) {
      // Vencida: queda en estado final para que getTransaction no la reporte como aprobable
      op.tx.status = 'failed';
      op.tx.description = `${op.tx.description} (venció sin aprobar)`;
      this.state(op.userId).transactions.push(structuredClone(op.tx));
      return { ok: false, reason: 'expired' };
    }
    if (code.trim() !== op.code) return { ok: false, reason: 'bad_code' };

    op.tx.status = 'pending';
    this.settle(op);
    return { ok: true, tx: structuredClone(op.tx) };
  }

  // Ejecuta la operación aprobada. Vuelve a revisar el saldo, porque pudo cambiar desde el preview.
  private settle(op: MockOperation): void {
    const from = this.balance(op.userId, op.input.amount.currency);
    const amount = new Decimal(op.input.amount.amount);
    if (amount.gt(from.available)) {
      op.tx.status = 'failed';
      op.tx.description = `${op.tx.description} (saldo insuficiente al aprobar)`;
    } else {
      from.available = fmt(new Decimal(from.available).minus(amount));
      if (op.credit) {
        const to = this.balance(op.userId, op.credit.currency);
        to.available = fmt(new Decimal(to.available).plus(op.credit.amount));
      }
      op.tx.status = 'success';
    }
    op.tx.at = this.now();
    this.state(op.userId).transactions.push(structuredClone(op.tx));
  }
}
