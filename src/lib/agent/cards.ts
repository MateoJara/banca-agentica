// Tarjetas del chat web (Mockups estilo/chat_*). El texto de cada mensaje es el mismo que sale por
// WhatsApp; la tarjeta es solo datos (montos como string decimal, fechas ISO) para que el chat web
// dibuje mejor la propuesta, la aprobación, el aviso de vencimiento y el resumen de cuenta.
// Archivo sin dependencias de servidor: el chat del navegador importa estos tipos.
import type { Currency, Money, RuleType } from '@/contratos';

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
      // Qué es balanceAfter: lo libre (abono a una meta, cambio pedido) o el saldo total. Sin esto, "Saldo restante en cuenta".
      balanceLabel?: string;
      // Propuestas que se dejaron de lado al crear esta ("Dejé de lado la propuesta de…"). La tarjeta las muestra arriba.
      notice?: string[];
      expiresAt: string;
      rates?: { colt?: string; usdt?: string }; // "0.14"
    }
  | { kind: 'approval'; beloRef: string; href: string; amount: Money; destination: string; expiresAt: string }
  | { kind: 'reminder'; amount: Money; minutesLeft: number; expiresAt: string }
  | {
      // Factura leída (pegada como texto o desde una foto). Si se pudo proponer el pago, trae la propuesta
      // y la tarjeta muestra los botones de respuesta.
      kind: 'invoice';
      source: 'photo' | 'text';
      issuer: string;
      amount: Money;
      belotag?: string;
      dueDate?: string;
      concept?: string;
      warnings: string[]; // alertas que piden revisar (subida, otro belotag, sin belotag…)
      note?: string; // aviso informativo (emisor nuevo)
      paid?: true; // comprobante de algo que ya se pagó: no hay nada que pagar
      proposal?: { id: string; expiresAt: string; balanceAfter: Money };
    }
  | {
      kind: 'balance';
      balances: Money[];
      cushion?: string;
      // currency: la meta Ahorro va en dólares (P2); sin ella se asume pesos (tarjetas guardadas antes)
      goal?: { name: string; saved: string; target: string; percent: number; currency?: Currency };
    };

export type { RuleType };
