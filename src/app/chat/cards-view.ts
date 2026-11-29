// Textos de las tarjetas del chat, sin React, para poder probarlos. ChatCards.tsx los dibuja.
import type { ChatCard } from '@/lib/agent/cards';

/** "0.14" → "14% E.A.", "0.105" → "10,5% E.A." (una tasa para mostrar, no es un monto). */
export function rateLabel(rate: string): string {
  return `${(Number.parseFloat(rate) * 100).toFixed(1).replace(/\.0$/, '').replace('.', ',')}% E.A.`;
}

type ProposalCard = Extract<ChatCard, { kind: 'proposal' }>;

/** Qué pasa con la plata, en una línea. */
export function proposalDestination(card: Pick<ProposalCard, 'action' | 'toCurrency' | 'belotag'>): string {
  if (card.action === 'transfer_belotag') return `Enviar a ${card.belotag ?? 'tu contacto'}`;
  if (card.toCurrency === 'USDT') return 'Pasar a dólares digitales (USDT)';
  if (card.toCurrency === 'COLt') return 'Pasar a pesos digitales (COLt)';
  return 'Apartar en tu sobre';
}

/**
 * El contexto de la propuesta sin lo que la tarjeta ya muestra (la propuesta y el saldo) ni las viñetas.
 * Se deja la línea de "Te propongo…" cuando dice cuánto recibe (alerta del dólar): es el dato que importa.
 */
export function proposalContext(lines: readonly string[]): string[] {
  return lines
    .filter((l) => (!l.startsWith('Te propongo') || l.includes('recibes')) && !l.startsWith('Te quedarían'))
    .map((l) => l.replace(/^•\s*/, ''));
}

/** Rótulo de la tarjeta: "Propuesta · Reparto de tu pago en dólares", sin repetir "Propuesta". */
export function proposalLabel(title: string): string {
  return title === 'Propuesta' ? 'Propuesta' : `Propuesta · ${title}`;
}
