// Router de comandos (H-32). Lo usan igual el chat web y WhatsApp (H-30, H-31):
// el mismo texto de entrada produce el mismo texto de salida en ambos canales.
// No mueve plata: solo lee el saldo a través de las dependencias que recibe.
import Decimal from 'decimal.js';
import type { Command, InboundMessage, Money, Rule } from '@/contratos';
import type { ChatCard } from './cards';
import { formatMoney } from '@/lib/format';
import { parseAmountCop } from './amount';
import type { GoalProgress } from '@/lib/engine/goals';
import type { Interpreted } from './interpreter';
import { invoiceReply, looksLikeInvoice, type InvoiceDeps } from './invoice-chat';
import {
  DIVIDIR_SIN_PAGADOR,
  parseTransfer,
  transfersNotReady,
  transferText,
  type TransferCommand,
  type TransferResult,
} from './transfers';

/** Lo que el router necesita de otros módulos. Se inyecta para poder simularlo. */
export type RouterDeps = {
  /** Saldos de la persona (en la app real sale de BeloClient). */
  getBalances(userId: string): Promise<Money[]>;
  /** Responde a "1", "2" o "3" sobre la propuesta pendiente (orquestador, P2). Opcional mientras no exista. */
  answerProposal?(userId: string, option: 1 | 2 | 3): Promise<string>;
  /** El "por qué" de la última propuesta (H-21), o undefined si no hay ninguna. */
  explainLatest?(userId: string): Promise<string | undefined>;
  /** Colchón de la persona en pesos, string decimal ("300000"), para "¿me alcanza?" (H-33). */
  getCushion(userId: string): Promise<string>;
  /** Intérprete IA (H-34) para frases que las regex no entienden. null = no entendió o falló. */
  interpret?(text: string): Promise<Interpreted | null>;
  /** Metas con su avance (H-13, orquestador de P2). */
  getGoals?(userId: string): Promise<GoalProgress[]>;
  /** Envíos y dividir la cuenta (H-36, orquestador de P2). Opcional mientras no exista. */
  proposeTransfer?(userId: string, cmd: TransferCommand): Promise<TransferResult>;
  /** Reglas de la persona, para el comando "reglas". Opcional. */
  getRules?(userId: string): Promise<Rule[]>;
  /** Deja una tarjeta junto a la respuesta (solo la dibuja el chat web; WhatsApp recibe el texto). */
  card?(card: ChatCard): void;
  /** Lee una cuenta de cobro pegada (H-40 y H-41, P4). Opcional: sin esto, el texto largo no se entiende. */
  analyzeInvoice?: InvoiceDeps['analyzeInvoice'];
};

export const SIN_METAS = 'Todavía no tienes metas. Puedes crearlas desde el panel.';

function goalsText(goals: GoalProgress[]): string {
  if (goals.length === 0) return SIN_METAS;
  const cop = (a: string) => formatMoney({ amount: a, currency: 'COLt' });
  return (
    'Tus metas:\n' +
    goals.map((g) => `• ${g.name}: ${cop(g.saved)} de ${cop(g.target)} (${g.percent}%)`).join('\n')
  );
}

export const ALCANZA_SIN_MONTO = '¿Por cuánto? Escríbeme por ejemplo: *¿me alcanza para 280 mil?*';

export const MENU =
  'Esto es lo que puedo hacer:\n' +
  '• *saldo*: cuánto tienes disponible\n' +
  '• *metas*: cómo van tus ahorros\n' +
  '• *reglas*: lo que el agente puede proponer, con tus límites\n' +
  '• *por qué*: la cuenta de mi última propuesta\n' +
  '• *¿me alcanza para 280 mil?*: si puedes gastar sin tocar tu colchón\n' +
  '• *menú*: ver esta lista\n' +
  '• *ayuda*: cómo funciono\n' +
  '• *sí, adelante*, *después* o *no, gracias*: para responder a una propuesta';

export const SIN_EXPLICACION = 'Todavía no te he hecho ninguna propuesta, así que no hay nada que explicar.';

export const AYUDA =
  'Soy tu agente de ahorro. Reviso tu saldo con las reglas que tú fijas y, cuando veo algo para ahorrar, ' +
  'te lo propongo con la cuenta hecha. Nada se mueve sin que lo apruebes en Belo.\n\n' +
  MENU;

export const NO_ENTENDI = 'No te entendí. ' + MENU;

export const SIN_PROPUESTA = 'No tienes ninguna propuesta pendiente en este momento.';

/** Quita tildes, signos y espacios de más para comparar comandos. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Convierte el texto de la persona en un comando. Solo regex: sin IA. */
export function parseCommand(text: string | undefined): Command {
  const t = normalize(text ?? '');
  if (/^(mi |ver |cual es mi |cuanto tengo de )?saldo( disponible)?$/.test(t) || t === 'cuanto tengo') {
    return { type: 'balance' };
  }
  if (/^(menu|opciones|comandos|hola|buenas|inicio)$/.test(t)) return { type: 'menu' };
  if (/^(ayuda|help|como funcionas)$/.test(t)) return { type: 'help' };
  if (/^(mis |ver )?(metas|sobres|ahorros)$/.test(t) || t === 'como van mis metas') return { type: 'goals' };
  if (/^(por que|porque|explicame|explica|y eso)( me (lo )?propones| eso)?$/.test(t)) return { type: 'why' };
  const answer = parseAnswer(t);
  if (answer) return { type: 'answer', option: answer };
  if (isCanAffordQuestion(t)) {
    const amount = parseAmountCop(text ?? '');
    if (amount) return { type: 'can_afford', amount: { amount, currency: 'COLt' } };
  }
  const transfer = parseTransfer(text ?? '');
  if (transfer && transfer !== 'split_no_payer') return transfer;
  return { type: 'unknown' };
}

// Respuestas en palabras a una propuesta. Solo frases cortas y completas: un "sí, pero mejor la
// mitad" no aprueba nada, va a la IA o se pregunta de nuevo. Los números 1/2/3 siguen como respaldo.
const SI = /^(si|sii+|sip|dale|de una|hagale|hazlo|hagamoslo|adelante|listo|ok|okay|va|vale|claro|apruebo|aprobar|acepto|confirmo|perfecto)( (si|dale|adelante|hazlo|hagale|de una|por favor|porfa|claro|listo|va))*$/;
const DESPUES = /^(despues|mas tarde|luego|ahora no|todavia no|dejalo pendiente|dejame pensarlo|lo pienso)( (gracias|porfa|por favor))?$/;
const NO = /^(no|nop|nel|mejor no|no gracias|no quiero|cancela|cancelar|rechazo|no lo hagas)( (gracias|porfa|por favor))?$/;

/** "sí, adelante" → 1, "después" → 2, "no, gracias" → 3 (sobre el texto ya normalizado). */
export function parseAnswer(normalized: string): 1 | 2 | 3 | null {
  const opt = /^(?:opcion )?([123])$/.exec(normalized);
  if (opt) return Number(opt[1]) as 1 | 2 | 3;
  if (SI.test(normalized)) return 1;
  if (DESPUES.test(normalized)) return 2;
  if (NO.test(normalized)) return 3;
  return null;
}

/** "¿me alcanza…?", "¿puedo gastar…?", "¿tengo para…?" (sobre el texto ya normalizado). */
function isCanAffordQuestion(normalized: string): boolean {
  return /\b(me alcanza|me alcanzan|alcanza|alcanzaria|puedo gastar|puedo comprar|tengo para)\b/.test(normalized);
}

/** H-33: compara lo que quiere gastar contra el saldo en pesos menos el colchón. */
function canAffordText(balances: Money[], amount: Money, cushionText: string): string {
  const available = new Decimal(balances.find((b) => b.currency === 'COLt')?.amount ?? '0');
  const spend = new Decimal(amount.amount);
  const cushion = new Decimal(cushionText);
  const cop = (d: Decimal) => formatMoney({ amount: d.toFixed(2), currency: 'COLt' });

  const overCushion = available.minus(spend).minus(cushion);
  if (overCushion.gte(0)) {
    return `Sí. Después de gastar ${cop(spend)} te quedan ${cop(overCushion)} por encima de tu colchón de ${cop(cushion)}.`;
  }
  if (available.gte(spend)) {
    return (
      `No sin tocar tu colchón. Te faltarían ${cop(overCushion.negated())} para no bajar de ${cop(cushion)}. ` +
      `Tienes ${cop(available)} en pesos.`
    );
  }
  return `No te alcanza: tienes ${cop(available)} en pesos y te faltarían ${cop(spend.minus(available))}.`;
}

export { formatMoney };

/** "Tus reglas activas": lee las reglas que Laura fijó (en /reglas) y las cuenta en una lista. */
export function rulesText(rules: readonly Rule[]): string {
  const cop = (a: string) => formatMoney({ amount: a, currency: 'COLt' });
  const active = rules.filter((r) => r.active);
  const lines: string[] = [];
  const idle = active.find((r) => r.type === 'idle_balance');
  if (idle) {
    lines.push(
      `• *Saldo ocioso*: aparta el ${idle.params.percent}% de lo que pase de ${cop(idle.params.cushion)} si el saldo lleva ${idle.params.idleHours} h quieto`,
    );
  }
  const round = active.find((r) => r.type === 'round_up');
  if (round) lines.push(`• *Redondeo*: a múltiplos de ${cop(round.params.multiple)}, con lote a las ${round.params.batchAt}`);
  const daily = active.find((r) => r.type === 'daily_cap');
  const monthly = active.find((r) => r.type === 'monthly_cap');
  if (daily && monthly) lines.push(`• *Topes*: ${cop(daily.params.amount)} al día y ${cop(monthly.params.amount)} al mes`);
  if (lines.length === 0) return 'No tienes reglas activas. Puedes activarlas en la sección *Reglas* de la web (/reglas).';
  return `Tus reglas activas:\n${lines.join('\n')}\nPuedes cambiarlas en la sección *Reglas* de la web (/reglas).`;
}

const esReglas = (normalized: string) => /^(mis |ver )?reglas( activas)?$/.test(normalized);

function balanceText(balances: Money[]): string {
  if (balances.length === 0) return 'No encontré saldos en tu cuenta.';
  const lines = balances.map((b) =>
    b.currency === 'COLt' ? `• Pesos: ${formatMoney(b)}` : `• Dólares digitales: ${formatMoney(b)}`,
  );
  return 'Tu saldo disponible:\n' + lines.join('\n');
}

/** Punto de entrada común de los canales: recibe el mensaje y devuelve el texto a responder. */
export async function handleMessage(msg: InboundMessage, deps: RouterDeps): Promise<string> {
  // Issue #20: una cuenta de cobro pegada (varias líneas con total y monto) va a los guardianes de facturas
  if (deps.analyzeInvoice && looksLikeInvoice(msg.text)) {
    return invoiceReply(msg.from, msg.text ?? '', { analyzeInvoice: deps.analyzeInvoice, proposeTransfer: deps.proposeTransfer });
  }

  if (deps.getRules && esReglas(normalize(msg.text ?? ''))) return rulesText(await deps.getRules(msg.from));

  let cmd = parseCommand(msg.text);

  // H-34: si las regex no entendieron, se le pregunta a la IA (si está activa). Si falla, sigue regex.
  if (cmd.type === 'unknown' && msg.text && deps.interpret) {
    const ai = await deps.interpret(msg.text);
    if (ai?.type === 'set_cushion') {
      return (
        `Entendí que quieres dejar siempre ${formatMoney(ai.amount)} en tu cuenta. ` +
        'Ese colchón lo cambias tú en la sección *Reglas* de la web (/reglas); yo no modifico tus reglas desde el chat.'
      );
    }
    if (ai) cmd = ai;
  }

  switch (cmd.type) {
    case 'balance': {
      const balances = await deps.getBalances(msg.from);
      if (deps.card && balances.length > 0) {
        const [cushion, goals] = await Promise.all([deps.getCushion(msg.from), deps.getGoals?.(msg.from) ?? []]);
        const goal = goals[0];
        deps.card({
          kind: 'balance',
          balances,
          ...(Number(cushion) > 0 ? { cushion } : {}),
          ...(goal ? { goal: { name: goal.name, saved: goal.saved, target: goal.target, percent: goal.percent } } : {}),
        });
      }
      return balanceText(balances);
    }
    case 'menu':
      return MENU;
    case 'help':
      return AYUDA;
    case 'why':
      return (await deps.explainLatest?.(msg.from)) ?? SIN_EXPLICACION;
    case 'goals':
      return goalsText((await deps.getGoals?.(msg.from)) ?? []);
    case 'answer':
      return deps.answerProposal ? deps.answerProposal(msg.from, cmd.option) : SIN_PROPUESTA;
    case 'can_afford': {
      const [balances, cushion] = await Promise.all([deps.getBalances(msg.from), deps.getCushion(msg.from)]);
      return canAffordText(balances, cmd.amount, cushion);
    }
    case 'send':
    case 'split':
      return deps.proposeTransfer ? transferText(await deps.proposeTransfer(msg.from, cmd)) : transfersNotReady(cmd);
    default:
      if (parseTransfer(msg.text ?? '') === 'split_no_payer') return DIVIDIR_SIN_PAGADOR;
      return isCanAffordQuestion(normalize(msg.text ?? '')) ? ALCANZA_SIN_MONTO : NO_ENTENDI;
  }
}
