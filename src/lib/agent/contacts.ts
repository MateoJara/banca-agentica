// Guardar contactos desde el chat. Belo solo paga a belotags de los contactos de Francisco (Belo simulado):
// una factura de un emisor que no está ahí ("@admin-cerezos") no se podía pagar. Ahora:
// - "guarda a @admin-cerezos como Edificio Los Cerezos", "agrega a @x", "guarda en contactos a @x": lo guarda.
// - Una factura sin alertas (o solo "emisor nuevo") cuyo belotag no está en contactos deja una oferta: con
//   "guardar contacto" se guarda con el nombre del emisor y se propone el pago, con la aprobación de siempre.
// Con alertas (subió, cambió el belotag, dos belotags) no se ofrece: es justo el caso de una estafa.
import type { Money } from '@/contratos';
import { registerDemoPart } from '@/lib/db/demo-state';
import { formatMoney } from '@/lib/format';
import { transferText, type TransferCommand, type TransferResult } from './transfers';

export type ContactOffer = { name: string; belotag: string; amount: Money };
export type SaveContactRequest = { belotag?: string; name?: string };

// Oferta pendiente por persona (la última factura que se puede pagar si guarda el contacto). Viaja con la demo.
const offers = new Map<string, ContactOffer>();
registerDemoPart('contactOffers', {
  dump: () => Object.fromEntries(offers),
  load: (data) => {
    offers.clear();
    for (const [userId, o] of Object.entries((data ?? {}) as Record<string, ContactOffer>)) {
      if (o?.belotag && o?.amount) offers.set(userId, o);
    }
  },
});

export function offerContact(userId: string, offer: ContactOffer): void {
  offers.set(userId, offer);
}

export function pendingContactOffer(userId: string): ContactOffer | undefined {
  return offers.get(userId);
}

export function resetContactOffers(): void {
  offers.clear();
}

const BELOTAG = /@[a-z0-9][a-z0-9._-]{1,30}/i;

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * "guardar contacto" (usa la oferta de la factura) o "guarda a @x como Nombre" / "agrega a @x" /
 * "guarda en contactos a @x". null si el mensaje no es de guardar un contacto.
 */
export function parseSaveContact(text: string | undefined): SaveContactRequest | null {
  if (!text) return null;
  const t = normalize(text);
  // Sin belotag: solo frases cortas que responden a la oferta
  if (/^(si |dale )?(guardar|guarda|guardalo|guardala|agregalo|agregala|agregar)( el| en| a| como)?( contacto| contactos| mis contactos)?( por favor| porfa)?$/.test(t)) {
    return {};
  }
  const tag = BELOTAG.exec(text)?.[0];
  if (!tag) return null;
  if (!/^(por favor |porfa )?(guarda|guardar|agrega|agregar|anade|anadir|registra|registrar)\b/.test(t)) return null;
  // "… como Nombre" después del belotag
  const after = text.slice(text.indexOf(tag) + tag.length);
  const name = /\bcomo\s+(.+)$/i.exec(after)?.[1]?.replace(/[.!¡¿?*]+$/g, '').trim();
  return { belotag: tag.toLowerCase(), ...(name ? { name } : {}) };
}

export type SaveContactDeps = {
  addContact(userId: string, c: { name: string; belotag: string }): { contact: { name: string; belotag: string }; created: boolean };
  proposeTransfer?(userId: string, cmd: TransferCommand): Promise<TransferResult>;
};

export const QUE_BELOTAG = 'No tengo ningún contacto pendiente por guardar. Escríbeme por ejemplo *guarda a @sofi como Sofi*.';

/** Guarda el contacto y, si viene de una factura, propone pagarla. Nunca mueve plata sin aprobación. */
export async function saveContactReply(userId: string, req: SaveContactRequest, deps: SaveContactDeps): Promise<string> {
  const offer = offers.get(userId);
  const belotag = req.belotag ?? offer?.belotag;
  if (!belotag) return QUE_BELOTAG;
  const fromOffer = offer && offer.belotag.toLowerCase() === belotag.toLowerCase() ? offer : undefined;
  const name = req.name ?? fromOffer?.name ?? belotag;

  let saved;
  try {
    saved = deps.addContact(userId, { name, belotag });
  } catch (e) {
    return `${e instanceof Error ? e.message : 'No pude guardar ese contacto'}. Escríbelo así: *guarda a @sofi como Sofi*.`;
  }
  const { contact, created } = saved;
  const head = created
    ? `Listo, guardé a ${contact.name} (${contact.belotag}) en tus contactos de Belo.`
    : `${contact.belotag} ya estaba en tus contactos como ${contact.name}.`;

  if (!fromOffer || !deps.proposeTransfer) return head;
  offers.delete(userId);
  const result = await deps.proposeTransfer(userId, { type: 'send', amount: fromOffer.amount, contact: contact.belotag });
  return `${head}\n\n${transferText(result)}`;
}

/** Texto para una factura cuyo belotag no está en contactos: ofrece guardarlo y pagar. */
export function offerText(offer: ContactOffer): string {
  return (
    `${offer.belotag} no está en tus contactos de Belo. Si es de quien te cobra, responde *guardar contacto*: ` +
    `lo guardo como «${offer.name}» y te propongo pagar ${formatMoney(offer.amount)}.`
  );
}
