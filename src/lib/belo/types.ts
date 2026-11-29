// Interfaz única hacia Belo. El orquestador depende de esto, no del mock ni del MCP.
// Las formas imitan las respuestas del MCP (docs/belo-mcp.md). Montos siempre como string decimal.
import type { Currency, Money } from '@/contratos';

// belo_get_balances
export type Balance = {
  currency: Currency;
  available: string; // "1450000.00"
  yield: { rate: string }; // tasa anual, "0.14" = 14%
  earned: string;
};

// belo_list_transactions / belo_get_transaction
export type TxType = 'deposit' | 'withdrawal' | 'swap' | 'transfer';
export type TxStatus = 'awaiting_approval' | 'pending' | 'success' | 'failed';
export type Tx = {
  id: string;
  type: TxType;
  direction: 'in' | 'out'; // in = ingreso, out = gasto o envío
  amount: Money;
  counterparty?: string; // belotag o comercio
  description?: string;
  status: TxStatus;
  at: string; // ISO 8601
};

// belo_list_contacts
export type Contact = { id: string; name: string; belotag: string };

// belo_preview_transfer (red BELOTAG) o una conversión de moneda
export type TransferInput = {
  userId: string;
  kind: 'transfer_belotag' | 'convert';
  amount: Money;
  to: { belotag?: string; currency?: Currency };
  idemKey: string;
};

// Cotización que espera la aprobación con link y código (vence a los 15 min)
export type Preview = {
  beloRef: string;
  approvalUrl: string;
  expiresAt: string;
  fee: Money;
  rate?: string; // tasa de cambio si es conversión
  debits: Money[]; // cuánto sale de cada saldo
};

// Tasa del dólar: pesos por 1 USDT ahora y el promedio de los últimos 30 días, como string decimal.
// En Belo real la tasa sale de la cotización (belo_preview_swap); el promedio lo guarda la app.
export type FxRate = { copPerUsdt: string; avg30d: string; at: string };

export interface BeloClient {
  getBalances(userId: string): Promise<Balance[]>;
  getFxRate(userId: string): Promise<FxRate>;
  listTransactions(userId: string, since?: string): Promise<Tx[]>;
  listContacts(userId: string): Promise<Contact[]>;
  previewTransfer(input: TransferInput): Promise<Preview>;
  getTransaction(ref: string): Promise<Tx>;
}
