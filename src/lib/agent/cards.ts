// Tarjetas del chat web (Mockups estilo/chat_*). El texto de cada mensaje es el mismo que sale por
// WhatsApp; la tarjeta es solo datos (montos como string decimal, fechas ISO) para que el chat web
// dibuje mejor la propuesta, la aprobación, el aviso de vencimiento y el resumen de cuenta.
// Archivo sin dependencias de servidor: el chat del navegador importa estos tipos.
import type { Money, RuleType } from '@/contratos';

export type ChatCard =
  | {
      kind: 'proposal';
      id: string;
      title: string;
      rule: string;
      amount: Money;
      action: 'convert' | 'transfer_belotag' | 'envelope_only';
      toCurrency?: 'COLt' | 'USDT';
      belotag?: string;
      lines: string[]; // el contexto de la propuesta, tal como lo redactó el explicador
      balanceAfter: Money;
      expiresAt: string;
      rates?: { colt?: string; usdt?: string }; // "0.14"
    }
  | { kind: 'approval'; beloRef: string; href: string; amount: Money; destination: string; expiresAt: string }
  | { kind: 'reminder'; amount: Money; minutesLeft: number; expiresAt: string }
  | {
      kind: 'balance';
      balances: Money[];
      cushion?: string;
      goal?: { name: string; saved: string; target: string; percent: number };
    };

export type { RuleType };
