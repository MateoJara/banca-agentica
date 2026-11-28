// H-36 (issue #15): "divide 180 mil entre 4, pagó @sofi" y "mándale 50 mil a mamá".
// Aquí solo se entiende la frase y se redacta la respuesta. El contacto lo resuelve el motor de P2
// y la plata se mueve solo con el flujo de siempre: propuesta → "1" → aprobación en Belo.
import type { Command, Proposal } from '@/contratos';
import type { Contact } from '@/lib/belo';
import { parseAmountCop } from './amount';
import { explainProposal } from './explainer';
import { formatMoney } from './router';

type SendCommand = Extract<Command, { type: 'send' }>;
type SplitCommand = Extract<Command, { type: 'split' }>;
export type TransferCommand = SendCommand | SplitCommand;

/** Lo que devuelve getOrchestrator().proposeTransfer (P2, issue #15). */
export type TransferResult =
  | { kind: 'proposed'; proposal: Proposal }
  | { kind: 'contact_none'; query: string }
  | { kind: 'contact_ambiguous'; options: Pick<Contact, 'name' | 'belotag'>[] }
  | { kind: 'insufficient' }
  | { kind: 'duplicate' };

// Verbos con o sin tilde: mándale, envíale, pásale, transfiérele (y sin "le")
const SEND = /^\s*(?:m[aá]nd(?:a|ale)|env[ií](?:a|ale)|p[aá]s(?:a|ale)|transfi[eé]r(?:e|ele))\s+(.+?)\s+a\s+(.+?)\s*[.!]*\s*$/i;
// "divide 180 mil entre 4, pagó @sofi" · "dividir 90 mil entre 3 personas y lo pagó Sofi"
const SPLIT =
  /^\s*divid(?:e|ir|amos)\s+(.+?)\s+entre\s+(\d{1,2})(?:\s+personas?)?\s*(?:[,;]?\s*(?:y\s+)?(?:lo\s+)?pag[oó]\s+(.+?))?\s*[.!]*\s*$/i;

/** Entiende las frases de envío y de dividir la cuenta. null si no es ninguna de las dos. */
export function parseTransfer(text: string): TransferCommand | 'split_no_payer' | null {
  const send = SEND.exec(text);
  if (send) {
    const amount = parseAmountCop(send[1]);
    const contact = send[2].trim();
    if (amount && contact) return { type: 'send', amount: { amount, currency: 'COLt' }, contact };
    return null;
  }
  const split = SPLIT.exec(text);
  if (split) {
    const total = parseAmountCop(split[1]);
    const people = Number(split[2]);
    if (!total || people < 2) return null;
    if (!split[3]) return 'split_no_payer';
    return { type: 'split', total: { amount: total, currency: 'COLt' }, people, payer: split[3].trim() };
  }
  return null;
}

export const DIVIDIR_SIN_PAGADOR = '¿Quién pagó la cuenta? Escríbelo así: *divide 180 mil entre 4, pagó @sofi*';

/** Mientras el orquestador no tenga proposeTransfer: se dice lo que se entendió, sin mover nada. */
export function transfersNotReady(cmd: TransferCommand): string {
  const que =
    cmd.type === 'send'
      ? `mandarle ${formatMoney(cmd.amount)} a ${cmd.contact}`
      : `dividir ${formatMoney(cmd.total)} entre ${cmd.people} y pagarle tu parte a ${cmd.payer}`;
  return `Entendí que quieres ${que}. Todavía no puedo hacer envíos desde el chat, así que no moví nada.`;
}

/** Respuesta para cada resultado del orquestador. */
export function transferText(r: TransferResult): string {
  switch (r.kind) {
    case 'proposed':
      return explainProposal(r.proposal).short;
    case 'contact_none':
      return `No encontré a «${r.query}» en tus contactos de Belo. Escríbeme su belotag, por ejemplo *@sofi*.`;
    case 'contact_ambiguous':
      return `¿A cuál? ${r.options.map((c) => `${c.name} (${c.belotag})`).join(' o ')}. Escríbelo con su belotag.`;
    case 'insufficient':
      return 'No te alcanza el saldo para ese envío, así que no moví nada.';
    case 'duplicate':
      return 'Ya te propuse ese mismo envío hace un momento. Responde *1* para aprobarlo.';
  }
}
