// "Mis contactos", "¿cuál es el belotag de mamá?", "¿a quién le he enviado plata?". Solo lee: los contactos
// de Belo y los envíos que ya salieron. A quien el agente le pagó con aprobación queda en los contactos
// (orquestador, rememberContact), así que aquí aparece con su último envío.
import type { Contact, Tx } from '@/lib/belo/types';
import { formatMoney } from '@/lib/format';

export type ContactsQuery = { kind: 'list' } | { kind: 'one'; query: string };

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LIST =
  /^(?:(?:ver|muestrame|mostrar|dame|pasame|cuales son|lista de|mi lista de|tengo) )?(?:mis |los |la lista de )?(?:contactos|belotags|agenda)(?: guardados| de belo)?$|^(?:a quien(?:es)? le(?:s)? (?:he|e|hemos) (?:enviado|mandado|transferido|pagado)(?: plata| dinero)?|a quien(?:es)? le(?:s)? envie(?: plata)?)$/;
const ONE = /^(?:cual es |dame |pasame |me pasas |me das )?(?:el )?(?:belotag|contacto|usuario de belo) de (?:mi |la |el )?(.{2,40})$/;

/** Entiende la pregunta (sin IA). null si no es sobre contactos. */
export function parseContactsQuery(text: string | undefined): ContactsQuery | null {
  const t = normalize(text ?? '');
  if (LIST.test(t)) return { kind: 'list' };
  const one = ONE.exec(t);
  if (one) return { kind: 'one', query: one[1].trim() };
  return null;
}

const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });

/** Último envío que salió hacia ese belotag (aprobado), o undefined. */
function lastSent(belotag: string, txs: readonly Tx[]): Tx | undefined {
  const tag = belotag.toLowerCase();
  return txs
    .filter((t) => t.direction === 'out' && t.status === 'success' && t.type === 'transfer' && t.counterparty?.toLowerCase() === tag)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
}

function line(c: Contact, txs: readonly Tx[]): string {
  const last = lastSent(c.belotag, txs);
  const sent = last ? ` · último envío ${formatMoney(last.amount)} el ${fecha.format(new Date(last.at))}` : '';
  return `• ${c.name}: ${c.belotag}${sent}`;
}

const key = (t: string) => normalize(t).replace(/^@/, '');

/** La respuesta, con los contactos y los envíos de Belo. */
export function contactsReply(q: ContactsQuery, contacts: readonly Contact[], txs: readonly Tx[]): string {
  if (contacts.length === 0) {
    return 'Todavía no tienes contactos guardados. Puedes decirme *guarda a @belotag como Nombre*.';
  }
  if (q.kind === 'list') {
    return `Tus contactos de Belo:\n${contacts.map((c) => line(c, txs)).join('\n')}\nPara enviarle a alguien: *mándale 50 mil a mamá*.`;
  }
  const wanted = key(q.query);
  const found = contacts.filter((c) => key(c.name) === wanted || key(c.belotag) === wanted || key(c.name).includes(wanted));
  if (found.length === 0) return `No tengo a «${q.query}» en tus contactos. Escribe *mis contactos* para verlos todos.`;
  return found.map((c) => line(c, txs).replace(/^• /, '')).join('\n');
}
