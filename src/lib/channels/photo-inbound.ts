// Una foto de factura que Francisco manda desde el chat web: se guarda en la conversación (sin la imagen:
// solo el aviso, la foto no se guarda en ninguna parte), la lee el agente y se guarda la respuesta con
// su tarjeta. Debe llamarse dentro de withDemoState.
import { getNotifier, replyToInvoicePhoto } from '@/lib/agent';
import type { ChatCard } from '@/lib/agent/cards';
import { withReplyCard } from '@/lib/agent/card-slot';
import type { Photo } from '@/lib/invoices/photo';
import { FOTO_RECIBIDA } from '@/lib/invoices/photo-shared';
import type { InboundResult } from './inbound';

export { FOTO_RECIBIDA };

export type PhotoInboundDeps = {
  reply: (userId: string, photo: Photo) => Promise<string>;
  record: (userId: string, from: 'francisco' | 'agente', text: string, card?: ChatCard) => number;
};

const realDeps: PhotoInboundDeps = {
  reply: replyToInvoicePhoto,
  record: (userId, from, text, card) => getNotifier().record(userId, from, text, card),
};

export async function processInvoicePhoto(
  userId: string,
  photo: Photo,
  deps: PhotoInboundDeps = realDeps,
): Promise<InboundResult> {
  const ids = [deps.record(userId, 'francisco', FOTO_RECIBIDA)];
  const { result: reply, card } = await withReplyCard(() => deps.reply(userId, photo));
  ids.push(deps.record(userId, 'agente', reply, card));
  return { reply, ids, ...(card ? { card } : {}) };
}
