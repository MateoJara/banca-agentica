// Notificador: lo que el agente dice por iniciativa propia (una propuesta nueva, el resultado de una
// operación). Cada aviso queda en una bandeja que lee el chat web y, si hay Twilio configurado,
// también sale por WhatsApp. Un fallo de WhatsApp no tumba el aviso: queda en la web y se registra.
import { LAURA_ID } from '@/lib/belo';
import type { Channel } from '@/contratos';
import { twilioConfigFromEnv, WhatsAppSender } from '@/lib/channels/whatsapp-sender';
import { registerDemoPart } from '@/lib/db/demo-state';

export type OutboxMessage = { id: number; text: string; at: string };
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

  async notify(userId: string, text: string): Promise<NotifyResult> {
    const msg: OutboxMessage = { id: ++this.lastId, text, at: this.deps.now?.() ?? new Date().toISOString() };
    this.outbox.set(userId, [...(this.outbox.get(userId) ?? []), msg]);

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
    this.outbox = new Map(Object.entries(structuredClone(d?.outbox ?? {})));
    this.lastId = d?.lastId ?? 0;
  }
}

export type NotifierDump = { lastId: number; outbox: Record<string, OutboxMessage[]> };

// Una sola instancia por proceso, igual que el BeloMock
const globalForNotifier = globalThis as unknown as { notifier?: Notifier };

export function getNotifier(): Notifier {
  globalForNotifier.notifier ??= (() => {
    const config = twilioConfigFromEnv();
    return new Notifier({
      whatsapp: config ? new WhatsAppSender(config) : null,
      // Demo de una sola persona: Laura es el número vinculado
      phoneFor: (userId) => (userId === LAURA_ID ? process.env.LAURA_PHONE : undefined),
    });
  })();
  return globalForNotifier.notifier;
}

// En Vercel cada petición puede caer en otra instancia: la bandeja se guarda con el resto de la demo
registerDemoPart('notifier', {
  dump: () => getNotifier().dump(),
  load: (data) => getNotifier().load(data),
});
