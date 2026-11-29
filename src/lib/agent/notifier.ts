// Notificador y conversación. Dos cosas:
// - notify(): lo que el agente dice por iniciativa propia (propuesta nueva, resultado). Queda en la
//   conversación y, si hay WhatsApp configurado (Twilio o Meta), también sale por ahí. Un fallo de WhatsApp no tumba el aviso.
// - record(): guarda un mensaje de Francisco o una respuesta del agente (web o WhatsApp) sin enviar nada,
//   para que el chat web muestre la conversación completa aunque se recargue (issue #16).
import { FRANCISCO_ID } from '@/lib/belo';
import type { Channel } from '@/contratos';
import { metaConfigFromEnv, WhatsAppCloudSender } from '@/lib/channels/whatsapp-cloud';
import { twilioConfigFromEnv, WhatsAppSender } from '@/lib/channels/whatsapp-sender';
import { registerDemoPart } from '@/lib/db/demo-state';
import type { ChatCard } from './cards';
import { linkedPhone } from '@/lib/channels/linked';

/** Canal de salida según WHATSAPP_PROVIDER: "meta" (Cloud API) o Twilio por defecto. null = sin WhatsApp. */
export function whatsappFromEnv(env: Record<string, string | undefined> = process.env): Channel | null {
  if (env.WHATSAPP_PROVIDER === 'meta') {
    const meta = metaConfigFromEnv(env);
    return meta ? new WhatsAppCloudSender(meta) : null;
  }
  const twilio = twilioConfigFromEnv(env);
  return twilio ? new WhatsAppSender(twilio) : null;
}

export type OutboxMessage = { id: number; text: string; at: string; from: 'francisco' | 'agente'; card?: ChatCard };

// Se guardan los últimos mensajes por persona (el estado de la demo viaja a Supabase en cada petición)
export const MAX_MESSAGES = 100;

export type NotifyResult = { id: number; whatsapp: 'sent' | 'skipped' | 'failed' };

export class Notifier {
  private outbox = new Map<string, OutboxMessage[]>();
  private lastId = 0;

  constructor(
    private deps: {
      whatsapp: Channel | null; // null = sin Twilio (local o pruebas)
      phoneFor(userId: string): string | undefined; // "whatsapp:+57..."
      now?: () => string;
    },
  ) {}

  /** Guarda un mensaje en la conversación sin enviarlo. Devuelve su id. */
  record(userId: string, from: OutboxMessage['from'], text: string, card?: ChatCard): number {
    const msg: OutboxMessage = {
      id: ++this.lastId,
      text,
      at: this.deps.now?.() ?? new Date().toISOString(),
      from,
      ...(card ? { card } : {}),
    };
    this.outbox.set(userId, [...(this.outbox.get(userId) ?? []), msg].slice(-MAX_MESSAGES));
    return msg.id;
  }

  async notify(userId: string, text: string, card?: ChatCard): Promise<NotifyResult> {
    const msg = { id: this.record(userId, 'agente', text, card) };

    const phone = this.deps.phoneFor(userId);
    if (!this.deps.whatsapp || !phone) return { id: msg.id, whatsapp: 'skipped' };
    try {
      await this.deps.whatsapp.send(phone, text);
      return { id: msg.id, whatsapp: 'sent' };
    } catch (err) {
      console.error('[notifier] WhatsApp no envió el aviso', err instanceof Error ? err.message : err);
      return { id: msg.id, whatsapp: 'failed' };
    }
  }

  /** Avisos con id mayor a `afterId`, en orden (el chat web pregunta cada pocos segundos). */
  list(userId: string, afterId = 0): OutboxMessage[] {
    return (this.outbox.get(userId) ?? []).filter((m) => m.id > afterId);
  }

  /**
   * Vacía la conversación de una persona ("borra el chat" o el botón del chat web). Solo los mensajes: no toca
   * la plata ni las propuestas. Si ya no queda nadie, los ids vuelven a cero y el chat web empieza de nuevo
   * (ve que el último id bajó, igual que con Reiniciar).
   */
  clear(userId: string): void {
    this.outbox.delete(userId);
    if (this.outbox.size === 0) this.lastId = 0;
  }

  /** Para el botón Reiniciar del panel de demo. */
  reset(): void {
    this.outbox.clear();
    this.lastId = 0;
  }

  /** Estado en JSON para guardarlo entre instancias (lib/db/demo-state, issue #11). */
  dump(): NotifierDump {
    return structuredClone({ lastId: this.lastId, outbox: Object.fromEntries(this.outbox) });
  }

  /** Carga lo guardado; undefined = arranque en frío (bandeja vacía). */
  load(data: unknown): void {
    const d = data as NotifierDump | undefined;
    // Estados guardados antes del #16 no traen `from`: eran todos avisos del agente
    const outbox = structuredClone(d?.outbox ?? {});
    for (const list of Object.values(outbox)) for (const m of list) m.from ??= 'agente';
    this.outbox = new Map(Object.entries(outbox));
    this.lastId = d?.lastId ?? 0;
  }
}

export type NotifierDump = { lastId: number; outbox: Record<string, OutboxMessage[]> };

// Una sola instancia por proceso, igual que el BeloMock
const globalForNotifier = globalThis as unknown as { notifier?: Notifier };

export function getNotifier(): Notifier {
  // Con recarga en caliente (npm run dev) puede quedar en memoria una instancia de una versión vieja
  // de la clase: se recrea conservando su contenido.
  const old = globalForNotifier.notifier;
  if (old && !(old instanceof Notifier)) {
    globalForNotifier.notifier = undefined;
    getNotifier().load((old as Partial<Notifier>).dump?.());
  }
  globalForNotifier.notifier ??= (() => {
    return new Notifier({
      whatsapp: whatsappFromEnv(),
      // Demo de una sola persona: Francisco es el número vinculado
      phoneFor: (userId) => (userId === FRANCISCO_ID ? linkedPhone() : undefined),
    });
  })();
  return globalForNotifier.notifier;
}

/** Vacía la conversación y los avisos. Lo llama el botón Reiniciar del panel (issue #16, P4). */
export function resetNotifier(): void {
  getNotifier().reset();
}

// En Vercel cada petición puede caer en otra instancia: la bandeja se guarda con el resto de la demo
registerDemoPart('notifier', {
  dump: () => getNotifier().dump(),
  load: (data) => getNotifier().load(data),
});
