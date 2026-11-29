// Lo que pasa cuando entra un mensaje de Francisco, igual por web y por WhatsApp (issue #11, D9):
// 1) se guarda su mensaje en la conversación (issue #16: el chat web la muestra aunque se recargue);
// 2) corre el vigía (en Vercel Hobby no hay cron) y el pipeline de P2, que crea y anuncia propuestas;
// 3) responde con el router y guarda la respuesta.
// Un fallo del vigía o del pipeline no deja a Francisco sin respuesta.
// Vive en channels y no en agent porque el pipeline ya importa el agente (evita un ciclo).
// Debe llamarse dentro de withDemoState.
import type { InboundMessage, WatchEvent } from '@/contratos';
import { getNotifier, replyTo, replyToInvoiceFile } from '@/lib/agent';
import { attachmentLabel, type Attachment } from '@/lib/agent/invoice-file';
import type { ChatCard } from '@/lib/agent/cards';
import { withReplyCard } from '@/lib/agent/card-slot';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { runWatcher } from '@/lib/watcher';

export type InboundDeps = {
  watch: (userId: string) => Promise<WatchEvent[]>;
  pipeline: (userId: string, events: readonly WatchEvent[]) => Promise<unknown>;
  reply: (msg: InboundMessage) => Promise<string>;
  /** Guarda un mensaje en la conversación; devuelve su id. */
  record: (userId: string, from: 'francisco' | 'agente', text: string, card?: ChatCard) => number;
  /** Factura en archivo (PDF o foto). Opcional para que las pruebas sin archivos no la necesiten. */
  replyFile?: (userId: string, file: Attachment) => Promise<string>;
};

const realDeps: InboundDeps = {
  watch: runWatcher,
  pipeline: runPipeline,
  reply: replyTo,
  record: (userId, from, text, card) => getNotifier().record(userId, from, text, card),
  replyFile: replyToInvoiceFile,
};

/** La respuesta y los ids de la conversación (mensaje de Francisco, respuesta) para que el chat no los repita. */
export type InboundResult = { reply: string; ids: number[]; card?: ChatCard };

/**
 * `file`: un archivo adjunto (factura en PDF o foto). Si viene, se responde la factura y el texto del
 * mensaje (el pie de foto) solo queda en la conversación.
 */
export async function processInbound(
  msg: InboundMessage,
  deps: InboundDeps = realDeps,
  file?: Attachment,
): Promise<InboundResult> {
  const ids: number[] = [];
  // Una imagen sin texto también queda registrada, para que la conversación tenga sentido
  const said = file ? [attachmentLabel(file), msg.text].filter(Boolean).join(' ') : (msg.text ?? (msg.mediaUrl ? '[imagen]' : ''));
  ids.push(deps.record(msg.from, 'francisco', said));
  try {
    const events = await deps.watch(msg.from);
    // Siempre: aunque no haya eventos nuevos, revisa vencimientos (H-22) y recordatorios de pago (D15)
    await deps.pipeline(msg.from, events);
  } catch (err) {
    console.error('[inbound] el vigía o el pipeline fallaron; se responde igual', err);
  }
  // Si la respuesta lleva tarjeta (propuesta, aprobación, resumen), el chat web la dibuja; WhatsApp solo recibe el texto
  const answer = file && deps.replyFile ? () => deps.replyFile!(msg.from, file) : () => deps.reply(msg);
  const { result: reply, card } = await withReplyCard(answer);
  ids.push(deps.record(msg.from, 'agente', reply, card));
  return { reply, ids, ...(card ? { card } : {}) };
}
