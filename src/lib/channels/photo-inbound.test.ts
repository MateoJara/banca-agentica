// Foto desde el chat web: queda el aviso en la conversación (sin la imagen) y la respuesta con su tarjeta.
import { describe, expect, it } from 'vitest';
import { setReplyCard } from '@/lib/agent/card-slot';
import type { ChatCard } from '@/lib/agent/cards';
import type { Photo } from '@/lib/invoices/photo';
import { fakeJpeg } from '@/test/photos';
import { FOTO_RECIBIDA, processInvoicePhoto } from './photo-inbound';

const photo: Photo = { mimeType: 'image/jpeg', bytes: fakeJpeg() };

describe('processInvoicePhoto', () => {
  it('guarda el aviso de Francisco, la respuesta y la tarjeta; la foto no se guarda', async () => {
    const saved: { from: string; text: string; card?: ChatCard }[] = [];
    const card: ChatCard = { kind: 'reminder', amount: { amount: '1.00', currency: 'COLt' }, minutesLeft: 1, expiresAt: '' };
    const r = await processInvoicePhoto('francisco', photo, {
      reply: async () => (setReplyCard(card), '📷 Leí la cuenta de cobro…'),
      record: (_u, from, text, c) => saved.push({ from, text, ...(c ? { card: c } : {}) }),
    });
    expect(saved).toEqual([
      { from: 'francisco', text: FOTO_RECIBIDA },
      { from: 'agente', text: '📷 Leí la cuenta de cobro…', card },
    ]);
    expect(r).toEqual({ reply: '📷 Leí la cuenta de cobro…', ids: [1, 2], card });
    expect(JSON.stringify(saved)).not.toContain('base64');
  });
});
