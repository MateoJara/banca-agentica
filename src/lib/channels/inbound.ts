// Lo que pasa cuando entra un mensaje de Laura, igual por web y por WhatsApp (issue #11, D9):
// 1) se guarda su mensaje en la conversación (issue #16: el chat web la muestra aunque se recargue);
// 2) corre el vigía (en Vercel Hobby no hay cron) y el pipeline de P2, que crea y anuncia propuestas;
// 3) responde con el router y guarda la respuesta.
// Un fallo del vigía o del pipeline no deja a Laura sin respuesta.
// Vive en channels y no en agent porque el pipeline ya importa el agente (evita un ciclo).
// Debe llamarse dentro de withDemoState.
import type { InboundMessage, WatchEvent } from '@/contratos';
import { getNotifier, replyTo } from '@/lib/agent';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { runWatcher } from '@/lib/watcher';

export type InboundDeps = {
  watch: (userId: string) => Promise<WatchEvent[]>;
  pipeline: (userId: string, events: readonly WatchEvent[]) => Promise<unknown>;
  reply: (msg: InboundMessage) => Promise<string>;
  /** Guarda un mensaje en la conversación; devuelve su id. */
  record: (userId: string, from: 'laura' | 'agente', text: string) => number;
};

const realDeps: InboundDeps = {
  watch: runWatcher,
  pipeline: runPipeline,
  reply: replyTo,
  record: (userId, from, text) => getNotifier().record(userId, from, text),
};

/** La respuesta y los ids de la conversación (mensaje de Laura, respuesta) para que el chat no los repita. */
export type InboundResult = { reply: string; ids: number[] };

export async function processInbound(msg: InboundMessage, deps: InboundDeps = realDeps): Promise<InboundResult> {
  const ids: number[] = [];
  // Una imagen sin texto también queda registrada, para que la conversación tenga sentido
  ids.push(deps.record(msg.from, 'laura', msg.text ?? (msg.mediaUrl ? '[imagen]' : '')));
  try {
    const events = await deps.watch(msg.from);
    // Siempre: aunque no haya eventos nuevos, revisa vencimientos (H-22) y recordatorios de pago (D15)
    await deps.pipeline(msg.from, events);
  } catch (err) {
    console.error('[inbound] el vigía o el pipeline fallaron; se responde igual', err);
  }
  const reply = await deps.reply(msg);
  ids.push(deps.record(msg.from, 'agente', reply));
  return { reply, ids };
}
