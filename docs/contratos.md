# Contratos entre módulos (borrador para acordar en el sprint 0)

Se acuerdan los 4 a las 1:45 p.m. (15 min) y luego solo cambian con aviso al equipo.
Pasan a código en `src/contratos/` (ver `docs/GUIA-CLAUDE.md`, sección 9). Dinero siempre como string decimal (`"450000.00"`).

```ts
export type Currency = 'COLt' | 'USDT';
export type Money = { amount: string; currency: Currency };        // string decimal, nunca number

// Regla que define Francisco
export type RuleType = 'idle_balance' | 'round_up' | 'payday' | 'income_split' | 'fx_alert' | 'bill_reminder' | 'daily_cap' | 'monthly_cap' | 'manual_transfer';
// income_split (D15): reparte un pago en USDT. Params: { taxPercent, savePercent, taxEnvelopeId, saveEnvelopeId, monthlyPesos? }
// fx_alert (D15): dólar sobre el promedio → cambiar parte de lo libre. Params: { minAboveAvgPercent, convertPercent, minFreeUsdt? }
// bill_reminder (D15): recuerda un pago fijo antes de que venza y propone pagarlo por belotag. Params: { daysBefore }
// WatchEvent nuevo (D15): { kind: 'fx_rate'; copPerUsdt; avg30d; at } cuando cambia la tasa del dólar
// manual_transfer: pedido directo de Francisco por el chat ("mándale…", "divide…", H-36). No es una regla
// configurable: nunca va en la tabla rules, solo en proposals.rule_type (issue #14).
export type Rule = { id: string; userId: string; type: RuleType; params: Record<string, string>; active: boolean };
// idle_balance: { cushion: "300000", idleHours: "4", percent: "50" }
// round_up:     { multiple: "10000", batchAt: "20:00" }
// payday:       { percent: "10", envelopeId: "..." }

// Evento que emite el vigía
export type WatchEvent =
  | { kind: 'expense_detected'; txId: string; amount: Money; at: string }
  | { kind: 'income_detected'; txId: string; amount: Money; at: string }
  | { kind: 'idle_balance'; available: Money; idleSince: string }
  | { kind: 'round_up_batch'; at: string };

// Propuesta que arma el motor (no mueve plata)
export type Proposal = {
  id: string; userId: string; ruleType: RuleType;
  action: 'convert' | 'transfer_belotag' | 'envelope_only';
  amount: Money; to?: { currency?: Currency; belotag?: string; envelopeId?: string };
  inputs: Record<string, string>;      // datos usados: saldo, colchón, horas...
  calculation: string;                 // "1.200.000 - 300.000 = 900.000 × 50% = 450.000"
  balanceAfter: Money;
  idemKey: string;                     // userId + ruleType + periodo
  status: OpStatus; expiresAt: string;
  envelopes?: { envelopeId: string; amount: Money }[]; // D15: abonos a sobres al terminar en success
};

// Operación en Belo (o en el mock)
export type OpStatus = 'proposed' | 'awaiting_approval' | 'pending' | 'success' | 'failed'
  | 'expired' | 'rejected' | 'blocked';
export type Operation = { id: string; proposalId: string; beloRef: string; approvalUrl: string; status: OpStatus; updatedAt: string };

// Explicación que redacta el agente
export type Explanation = { short: string; why: string };   // short ≤ 6 líneas en WhatsApp

// Mensaje entrante normalizado (web o WhatsApp)
export type InboundMessage = { channel: 'web' | 'whatsapp'; from: string; text?: string; mediaUrl?: string; at: string };
export interface Channel { send(to: string, text: string): Promise<void> }

// Comando que produce el router (regex o IA), validado con Zod
export type Command =
  | { type: 'balance' } | { type: 'menu' } | { type: 'help' } | { type: 'why' } | { type: 'goals' }
  | { type: 'answer'; option: 1 | 2 | 3 }
  | { type: 'can_afford'; amount: Money }
  | { type: 'set_rule'; rule: Pick<Rule, 'type' | 'params'> }
  | { type: 'split'; total: Money; people: number; payer: string }
  | { type: 'send'; amount: Money; contact: string }
  | { type: 'unknown' };
```

Transiciones permitidas: `proposed → awaiting_approval | rejected | expired | blocked`,
`awaiting_approval → pending | expired`, `pending → success | failed`. Cualquier otra se ignora.
