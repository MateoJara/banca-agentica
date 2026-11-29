// H-36 (issue #15): "divide 180 mil entre 4, pagó @sofi" y "mándale 50 mil a mamá".
// Aquí solo se entiende la frase y se redacta la respuesta. El contacto lo resuelve el motor de P2
// y la plata se mueve solo con el flujo de siempre: propuesta → "1" → aprobación en Belo.
// Tipos de P2 (orquestador): si cambian, el typecheck avisa aquí
import type { TransferCommand, TransferResult } from '@/lib/orchestrator';
import { parseAmountCop } from './amount';
import { explainProposal, supersededLines } from './explainer';
import { formatMoney } from './router';

export type { TransferCommand, TransferResult };

// Verbos con o sin tilde: mándale, envíale, pásale, transfiérele, págale (y sin "le")
const SEND = /^\s*(?:m[aá]nd(?:a|ale)|env[ií](?:a|ale)|p[aá]s(?:a|ale)|transfi[eé]r(?:e|ele)|p[aá]g(?:a|ale))\s+(.+?)\s+a\s+(.+?)\s*[.!]*\s*$/i;
// "divide 180 mil entre 4, pagó @sofi" · "dividir 90 mil entre 3 personas y lo pagó Sofi"
const SPLIT =
  /^\s*divid(?:e|ir|amos)\s+(.+?)\s+entre\s+(\d{1,2})(?:\s+personas?)?\s*(?:[,;]?\s*(?:y\s+)?(?:lo\s+)?pag[oó]\s+(.+?))?\s*[.!]*\s*$/i;

// Los envíos a contactos van en pesos: "mándale 20 dólares a mamá" no se lee como $20
const EN_DOLARES = /(d[oó]lar|usd|verdes?)/i;

/** "mándale 20 dólares a mamá": un envío pedido en dólares, que el motor todavía no hace. */
export function isUsdSend(text: string): boolean {
  const send = SEND.exec(text);
  return !!send && EN_DOLARES.test(send[1]);
}

export const ENVIO_EN_DOLARES =
  'Por ahora los envíos a tus contactos van en pesos, así que no moví nada. Dime cuánto en pesos, por ejemplo ' +
  '*mándale 80 mil a mamá*. Si quieres usar tus dólares, primero cámbialos: *cambia 20 dólares a pesos*.';

/** Entiende las frases de envío y de dividir la cuenta. null si no es ninguna de las dos. */
export function parseTransfer(text: string): TransferCommand | 'split_no_payer' | null {
  const send = SEND.exec(text);
  if (send) {
    if (EN_DOLARES.test(send[1])) return null;
    const amount = parseAmountCop(send[1]);
    // "a mi mamá por su cumple" → "mamá": sin posesivo ni el motivo que viene después
    const contact = send[2]
      .trim()
      .replace(/^(mi|mis|a mi|la|el)\s+/i, '')
      .replace(/\s+(por|para|que|porque|de regalo|como)\b.*$/i, '')
      .trim();
    // "pasa 500 mil a dólares" es un cambio de moneda, no un envío (lo entiende tool-parse)
    if (/^(d[oó]lares?|usd|usdt|pesos|colt)$/i.test(contact)) return null;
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
      return [...supersededLines(r.superseded), explainProposal(r.proposal).short].join('\n');
    case 'contact_none':
      // Si ya escribió un belotag, pedírselo otra vez no sirve: se le ofrece guardarlo
      return /^@[a-z0-9][a-z0-9._-]{1,30}$/i.test(r.query.trim())
        ? `${r.query} no está en tus contactos de Belo. Si es correcto, responde *guardar contacto* y te armo el envío.`
        : `No encontré a «${r.query}» en tus contactos de Belo. Escríbeme su belotag, por ejemplo *@sofi*.`;
    case 'contact_ambiguous':
      return `¿A cuál? ${r.options.map((c) => `${c.name} (${c.belotag})`).join(' o ')}. Escríbelo con su belotag.`;
    case 'insufficient':
      return 'No te alcanza el saldo para ese envío, así que no moví nada.';
    case 'duplicate':
      return 'Ya te propuse ese mismo envío hace un momento. Dime *sí, adelante* para aprobarlo.';
    case 'capped': // un pedido directo no se recorta en silencio: se avisa
      return `No lo puedo enviar porque pasaría tus topes. Hoy te quedan ${formatMoney({ amount: r.room, currency: 'COLt' })} disponibles. No moví nada.`;
    case 'invalid': // el motivo viene en español desde el motor
      return `${r.reason}. No moví nada.`.replace(/\.\. /, '. ');
  }
}
