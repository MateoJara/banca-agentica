// H-36 Pagos por belotag pedidos en el chat: "divide 180 mil entre 4, pagó @sofi" y
// "mándale 50 mil a mamá". Funciones puras: resuelven el contacto, calculan la parte y arman la
// propuesta. Nada se mueve sin la aprobación en Belo, igual que las reglas automáticas.
import Decimal from 'decimal.js';
import type { Money } from '@/contratos';
import type { Contact } from '@/lib/belo';
import type { ProposalDraft } from './idle-balance';
import { formatCop, isMoneyText, toAmountText, toDecimal } from './money';

// Montos que llegan del chat: "50.000" con punto de miles se leería como 50 pesos. Se rechaza.
function moneyFromChat(value: string): Decimal {
  if (!isMoneyText(value)) throw new Error(`Monto inválido: "${value}" (sin puntos de miles)`);
  return toDecimal(value);
}

// Pedido directo de Francisco, no una regla automática: ruleType 'manual_transfer' (contrato, issue #14)
export type TransferDraft = ProposalDraft & { ruleType: 'manual_transfer' };

export const MAX_SPLIT_PEOPLE = 20;

// "Mamá", "mama", "@mama-francisco" → "mama", "mama-francisco"
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/^@/, '');
}

export type ContactMatch =
  | { kind: 'found'; contact: Contact }
  | { kind: 'ambiguous'; options: Contact[] }
  | { kind: 'none' };

// Busca por belotag exacto, luego por nombre exacto, luego por nombre que empieza igual.
// Si hay más de uno, no adivina: el chat pregunta a cuál.
export function resolveContact(contacts: readonly Contact[], query: string): ContactMatch {
  const q = normalize(query);
  if (!q) return { kind: 'none' };
  const byTag = contacts.filter((c) => normalize(c.belotag) === q);
  if (byTag.length === 1) return { kind: 'found', contact: byTag[0] };
  const byName = contacts.filter((c) => normalize(c.name) === q);
  if (byName.length === 1) return { kind: 'found', contact: byName[0] };
  const candidates = byName.length > 1 ? byName : contacts.filter((c) => normalize(c.name).startsWith(q));
  if (candidates.length === 1) return { kind: 'found', contact: candidates[0] };
  return candidates.length > 1 ? { kind: 'ambiguous', options: candidates } : { kind: 'none' };
}

// Parte de cada persona, redondeada hacia arriba al peso para que quien pagó no quede corto
export function splitShare(total: Decimal, people: number): Decimal {
  if (!Number.isInteger(people) || people < 2 || people > MAX_SPLIT_PEOPLE) {
    throw new Error(`Se divide entre 2 y ${MAX_SPLIT_PEOPLE} personas`);
  }
  if (total.lte(0)) throw new Error('El total debe ser mayor que cero');
  return total.div(people).toDecimalPlaces(0, Decimal.ROUND_UP);
}

// Minuto en Bogotá: dos "mándale" iguales en el mismo minuto son el mismo pedido (doble envío)
function bogotaMinute(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new Error(`Fecha inválida: now="${iso}"`);
  return new Date(ms - 5 * 3600_000).toISOString().slice(0, 16);
}

type BaseInput = { userId: string; contact: Contact; balance: Money; now: string };

function build(
  input: BaseInput,
  amount: Decimal,
  calculation: string,
  inputs: Record<string, string>,
): TransferDraft | null {
  const { userId, contact, balance, now } = input;
  if (balance.currency !== 'COLt') return null;
  if (amount.lte(0)) return null;
  const current = toDecimal(balance.amount);
  if (amount.gt(current)) return null; // no alcanza: el chat lo dice, no se propone

  return {
    userId,
    ruleType: 'manual_transfer',
    action: 'transfer_belotag',
    amount: { amount: toAmountText(amount), currency: 'COLt' },
    to: { belotag: contact.belotag },
    inputs: { ...inputs, contact: contact.name, belotag: contact.belotag, balance: toAmountText(current) },
    calculation,
    balanceAfter: { amount: toAmountText(current.minus(amount)), currency: 'COLt' },
    idemKey: `${userId}:manual_transfer:${contact.belotag}:${toAmountText(amount)}:${bogotaMinute(now)}`,
  };
}

// "mándale 50 mil a mamá"
export function buildSendDraft(input: BaseInput & { amount: Money }): TransferDraft | null {
  if (input.amount.currency !== 'COLt') return null;
  const amount = moneyFromChat(input.amount.amount);
  return build(input, amount, `${formatCop(amount)} a ${input.contact.name} (${input.contact.belotag})`, {
    kind: 'send',
  });
}

// "divide 180 mil entre 4, pagó @sofi": Francisco le paga su parte a quien pagó
export function buildSplitDraft(input: BaseInput & { total: Money; people: number }): TransferDraft | null {
  if (input.total.currency !== 'COLt') return null;
  const total = moneyFromChat(input.total.amount);
  const share = splitShare(total, input.people);
  const exact = total.div(input.people);
  const note = share.eq(exact) ? '' : ' (redondeado hacia arriba al peso)';
  return build(
    input,
    share,
    `${formatCop(total)} ÷ ${input.people} = ${formatCop(share)}${note}: tu parte para ${input.contact.name} (${input.contact.belotag})`,
    { kind: 'split', total: toAmountText(total), people: String(input.people) },
  );
}
