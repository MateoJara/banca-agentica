// Lógica del chat web sin React, para poder probarla: negritas de WhatsApp, links de aprobación,
// viñetas y cuándo una tarjeta muestra sus botones. ChatClient.tsx solo dibuja lo que esto devuelve.

export type TextPart = { text: string; bold: boolean };

const BOLD = /^\*[^*\n]+\*$/;

/** "*saldo*: cuánto" → [{saldo, negrita}, {": cuánto"}]. Nunca interpreta HTML: solo parte el texto. */
export function splitBold(text: string): TextPart[] {
  return text
    .split(/(\*[^*\n]+\*)/g)
    .filter((part) => part !== '')
    // Negrita solo si el trozo completo es *texto* en una sola línea (como lo marca WhatsApp)
    .map((part) => (BOLD.test(part) ? { text: part.slice(1, -1), bold: true } : { text: part, bold: false }));
}

const LINK = /(https?:\/\/\S+|\/aprobar\/\S+)/;

export type AgentBlock =
  | { key: string; kind: 'link'; href: string }
  | { key: string; kind: 'line'; text: string; bullet: boolean };

/**
 * Texto del agente en bloques: cada link (de /aprobar o completo) es un bloque aparte para dibujarlo como
 * tarjeta, y cada línea es un párrafo; las que empiezan con "• " son viñetas. Las líneas vacías del borde
 * de cada trozo se quitan; las de en medio se conservan.
 */
export function splitAgentText(text: string): AgentBlock[] {
  const out: AgentBlock[] = [];
  text.split(LINK).forEach((part, i) => {
    if (i % 2 === 1) {
      out.push({ key: `${i}`, kind: 'link', href: part });
      return;
    }
    part
      .split('\n')
      .filter((line, j, all) => line !== '' || (j > 0 && j < all.length - 1))
      .forEach((line, j) => {
        const bullet = line.startsWith('• ');
        out.push({ key: `${i}-${j}`, kind: 'line', text: bullet ? line.slice(2) : line, bullet });
      });
  });
  return out;
}

type ChatMsg = { from: 'francisco' | 'agente'; card?: { kind: string; proposal?: unknown }; text?: string; error?: boolean };

// Mensajes de texto que esperan un sí o un no (cuando no traen tarjeta): debajo van los mismos tres botones
const PIDE_RESPUESTA = /\*sí, adelante\*/i;

function waitsForAnswer(m: ChatMsg): boolean {
  if (m.card) {
    // Una factura solo espera respuesta si se pudo proponer el pago
    if (m.card.kind === 'invoice') return Boolean(m.card.proposal);
    return m.card.kind === 'proposal' || m.card.kind === 'reminder';
  }
  return m.from === 'agente' && !m.error && PIDE_RESPUESTA.test(m.text ?? '');
}

/**
 * Índice del mensaje que debe mostrar los botones "Sí, adelante / Después / No, gracias": la última
 * propuesta o aviso de vencimiento (o el último texto del agente que pide *sí, adelante*), y solo si Francisco
 * no ha escrito nada después. -1 = ninguno.
 */
export function openCardIndex(msgs: readonly ChatMsg[]): number {
  const last = msgs.reduce((acc, m, i) => (waitsForAnswer(m) ? i : acc), -1);
  if (last === -1) return -1;
  return msgs.slice(last + 1).some((m) => m.from === 'francisco') ? -1 : last;
}

// Lo más largo que se pega de una vez (una factura). Debe ser igual a MAX_INVOICE_CHARS de lib/invoices.
export const MAX_PASTE_CHARS = 4000;

/** Texto pegado con dos o más líneas con contenido (una factura, una lista): se manda sin juntar las líneas. */
export function isMultiline(text: string): boolean {
  return text.split(/\r?\n/).filter((l) => l.trim() !== '').length >= 2;
}

/** Mensajes del servidor que el chat todavía no pintó: más nuevos que el último visto y sin repetir id. */
export function newServerMessages<T extends { id: number }>(messages: readonly T[], lastId: number, seen: ReadonlySet<number>): T[] {
  const out: T[] = [];
  const ids = new Set<number>();
  for (const m of messages) {
    if (m.id <= lastId || seen.has(m.id) || ids.has(m.id)) continue;
    ids.add(m.id);
    out.push(m);
  }
  return out;
}
