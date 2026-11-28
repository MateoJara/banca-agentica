// TEMPORAL: copia de los tipos de docs/contratos.md que usa el router.
// Cuando P1 suba src/contratos/, se borra este archivo y se importa desde allá.
export type Currency = 'COLt' | 'USDT';
export type Money = { amount: string; currency: Currency }; // string decimal, nunca number

export type InboundMessage = {
  channel: 'web' | 'whatsapp';
  from: string;
  text?: string;
  mediaUrl?: string;
  at: string;
};

export type Command =
  | { type: 'balance' }
  | { type: 'menu' }
  | { type: 'help' }
  | { type: 'why' }
  | { type: 'goals' }
  | { type: 'answer'; option: 1 | 2 | 3 }
  | { type: 'can_afford'; amount: Money }
  | { type: 'unknown' };
