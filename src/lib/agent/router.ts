// Router de comandos (H-32). Lo usan igual el chat web y WhatsApp (H-30, H-31):
// el mismo texto de entrada produce el mismo texto de salida en ambos canales.
// No mueve plata: solo lee el saldo a través de las dependencias que recibe.
import type { Command, InboundMessage, Money } from '@/contratos';

/** Lo que el router necesita de otros módulos. Se inyecta para poder simularlo. */
export type RouterDeps = {
  /** Saldos de la persona (en la app real sale de BeloClient). */
  getBalances(userId: string): Promise<Money[]>;
  /** Responde a "1", "2" o "3" sobre la propuesta pendiente (orquestador, P2). Opcional mientras no exista. */
  answerProposal?(userId: string, option: 1 | 2 | 3): Promise<string>;
  /** El "por qué" de la última propuesta (H-21), o undefined si no hay ninguna. */
  explainLatest?(userId: string): Promise<string | undefined>;
};

export const MENU =
  'Esto es lo que puedo hacer:\n' +
  '• *saldo*: cuánto tienes disponible\n' +
  '• *por qué*: la cuenta de mi última propuesta\n' +
  '• *menú*: ver esta lista\n' +
  '• *ayuda*: cómo funciono\n' +
  '• *1*, *2* o *3*: aprobar, más tarde o no';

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
  if (/^(por que|porque|explicame|explica|y eso)( me (lo )?propones| eso)?$/.test(t)) return { type: 'why' };
  const opt = /^(?:opcion )?([123])$/.exec(t);
  if (opt) return { type: 'answer', option: Number(opt[1]) as 1 | 2 | 3 };
  return { type: 'unknown' };
}

/** Pone puntos de miles a la parte entera de un string decimal, sin pasar por float. */
function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** "1450000.00" COLt → "$1.450.000"; "12.5" USDT → "12,50 USDT". */
export function formatMoney(m: Money): string {
  const negative = m.amount.trim().startsWith('-');
  const [rawInt, rawDec = ''] = m.amount.trim().replace(/^[-+]/, '').split('.');
  const intPart = groupThousands(rawInt.replace(/^0+(?=\d)/, '') || '0');
  const sign = negative ? '-' : '';
  if (m.currency === 'COLt') return `${sign}$${intPart}`;
  const dec = (rawDec + '00').slice(0, 2);
  return `${sign}${intPart},${dec} USDT`;
}

function balanceText(balances: Money[]): string {
  if (balances.length === 0) return 'No encontré saldos en tu cuenta.';
  const lines = balances.map((b) =>
    b.currency === 'COLt' ? `• Pesos: ${formatMoney(b)}` : `• Dólares digitales: ${formatMoney(b)}`,
  );
  return 'Tu saldo disponible:\n' + lines.join('\n');
}

/** Punto de entrada común de los canales: recibe el mensaje y devuelve el texto a responder. */
export async function handleMessage(msg: InboundMessage, deps: RouterDeps): Promise<string> {
  const cmd = parseCommand(msg.text);
  switch (cmd.type) {
    case 'balance':
      return balanceText(await deps.getBalances(msg.from));
    case 'menu':
      return MENU;
    case 'help':
      return AYUDA;
    case 'why':
      return (await deps.explainLatest?.(msg.from)) ?? SIN_EXPLICACION;
    case 'answer':
      return deps.answerProposal ? deps.answerProposal(msg.from, cmd.option) : SIN_PROPUESTA;
    default:
      return NO_ENTENDI;
  }
}
