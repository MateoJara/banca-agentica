// Tipos compartidos entre módulos. Fuente: docs/contratos.md.
// Solo los cambia el dueño de contratos (P1) después de un issue con la etiqueta `contrato`.
// Dinero siempre como string decimal ("450000.00"), nunca number.

export type Currency = 'COLt' | 'USDT';
export type Money = { amount: string; currency: Currency };

// Regla que define Francisco
export type RuleType =
  | 'idle_balance'
  | 'round_up'
  | 'payday'
  | 'income_split'
  | 'fx_alert'
  | 'bill_reminder'
  | 'daily_cap'
  | 'monthly_cap'
  | 'manual_transfer';
// income_split (D15): al llegar un pago en USDT, aparta % en sobres (se quedan en dólares) y cambia
// el resto a pesos. Params: { taxPercent: "15", savePercent: "20", taxEnvelopeId, saveEnvelopeId, monthlyPesos? }
// fx_alert (D15): si el dólar está sobre el promedio del mes, propone cambiar parte de los dólares libres.
// Params: { minAboveAvgPercent: "3", convertPercent: "50", minFreeUsdt: "50" }
// bill_reminder (D15): recuerda un pago fijo antes de que venza y propone pagarlo. Params: { daysBefore: "1" }
// manual_transfer: pedido directo de Francisco por el chat ("mándale…", "divide…", H-36). No es una regla
// configurable: nunca va en la tabla rules, solo en proposals.rule_type (issue #14).
export type Rule = {
  id: string;
  userId: string;
  type: RuleType;
  params: Record<string, string>;
  active: boolean;
};
// idle_balance: { cushion: "300000", idleHours: "4", percent: "50" }
// round_up:     { multiple: "10000", batchAt: "20:00" }
// payday:       { percent: "10", envelopeId: "..." }

// Evento que emite el vigía
export type WatchEvent =
  | { kind: 'expense_detected'; txId: string; amount: Money; at: string }
  | { kind: 'income_detected'; txId: string; amount: Money; at: string }
  | { kind: 'idle_balance'; available: Money; idleSince: string }
  | { kind: 'round_up_batch'; at: string }
  | { kind: 'fx_rate'; copPerUsdt: string; avg30d: string; at: string }; // D15: cambió la tasa del dólar

// Estados de una propuesta u operación
export type OpStatus =
  | 'proposed'
  | 'awaiting_approval'
  | 'pending'
  | 'success'
  | 'failed'
  | 'expired'
  | 'rejected'
  | 'blocked';

// Transiciones permitidas. Cualquier otra se ignora.
export const ALLOWED_TRANSITIONS: Record<OpStatus, readonly OpStatus[]> = {
  proposed: ['awaiting_approval', 'rejected', 'expired', 'blocked'],
  // 'rejected' desde aquí = Francisco cancela la operación antes de poner el código (/aprobar)
  awaiting_approval: ['pending', 'expired', 'rejected'],
  pending: ['success', 'failed'],
  success: [],
  failed: [],
  expired: [],
  rejected: [],
  blocked: [],
};

// Propuesta que arma el motor (no mueve plata)
export type Proposal = {
  id: string;
  userId: string;
  ruleType: RuleType;
  action: 'convert' | 'transfer_belotag' | 'envelope_only';
  amount: Money;
  to?: { currency?: Currency; belotag?: string; envelopeId?: string };
  inputs: Record<string, string>; // datos usados: saldo, colchón, horas...
  calculation: string; // "1.200.000 - 300.000 = 900.000 × 50% = 450.000"
  balanceAfter: Money;
  idemKey: string; // userId + ruleType + periodo
  status: OpStatus;
  expiresAt: string;
  // D15: lo que se abona a cada sobre cuando la operación termina en success (reparto del pago).
  // Sin esto, se abona `amount` al sobre de `to.envelopeId` (o a la primera meta), como antes.
  envelopes?: { envelopeId: string; amount: Money }[];
};

// Operación en Belo (o en el mock)
export type Operation = {
  id: string;
  proposalId: string;
  beloRef: string;
  approvalUrl: string;
  status: OpStatus;
  updatedAt: string;
};

// Explicación que redacta el agente
export type Explanation = { short: string; why: string }; // short ≤ 6 líneas en WhatsApp

// Mensaje entrante normalizado (web o WhatsApp)
export type InboundMessage = {
  channel: 'web' | 'whatsapp';
  from: string;
  text?: string;
  mediaUrl?: string;
  at: string;
};
export interface Channel {
  send(to: string, text: string): Promise<void>;
}

// Comando que produce el router (regex o IA), validado con Zod
export type Command =
  | { type: 'balance' }
  | { type: 'menu' }
  | { type: 'help' }
  | { type: 'why' }
  | { type: 'goals' }
  | { type: 'summary' } // D15: resumen de la quincena
  // D15: "recuérdame pagar Netflix el 4". Recordatorio mensual; el monto es opcional
  | { type: 'add_reminder'; name: string; dueDay: number; amount?: Money }
  | { type: 'answer'; option: 1 | 2 | 3 }
  | { type: 'can_afford'; amount: Money }
  | { type: 'set_rule'; rule: Pick<Rule, 'type' | 'params'> }
  | { type: 'split'; total: Money; people: number; payer: string }
  | { type: 'send'; amount: Money; contact: string }
  | { type: 'unknown' };
