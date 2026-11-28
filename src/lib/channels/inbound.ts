// Lo que pasa cuando entra un mensaje de Laura, igual por web y por WhatsApp (issue #11, D9):
// 1) corre el vigía (en Vercel Hobby no hay cron) y el pipeline de P2, que crea y anuncia propuestas;
// 2) responde el mensaje con el router.
// Un fallo del vigía o del pipeline no deja a Laura sin respuesta.
// Vive en channels y no en agent porque el pipeline ya importa el agente (evita un ciclo).
// Debe llamarse dentro de withDemoState.
import type { InboundMessage, WatchEvent } from '@/contratos';
import { replyTo } from '@/lib/agent';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { runWatcher } from '@/lib/watcher';

export type InboundDeps = {
  watch: (userId: string) => Promise<WatchEvent[]>;
  pipeline: (userId: string, events: readonly WatchEvent[]) => Promise<unknown>;
  reply: (msg: InboundMessage) => Promise<string>;
};

const realDeps: InboundDeps = { watch: runWatcher, pipeline: runPipeline, reply: replyTo };

export async function processInbound(msg: InboundMessage, deps: InboundDeps = realDeps): Promise<string> {
  try {
    const events = await deps.watch(msg.from);
    if (events.length > 0) await deps.pipeline(msg.from, events);
  } catch (err) {
    console.error('[inbound] el vigía o el pipeline fallaron; se responde igual', err);
  }
  return deps.reply(msg);
}
