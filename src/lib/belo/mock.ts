// BeloMock: imita a Belo con estado en memoria del servidor.
// Por ahora implementa las lecturas; preview y estado de operación llegan en el resto de H-02.
// Más adelante el estado pasa a Supabase (en Vercel la memoria no persiste entre invocaciones).
import { LAURA_ID, lauraInitialState, type MockBeloState } from './laura';
import type { Balance, BeloClient, Contact, Preview, TransferInput, Tx } from './types';

export class BeloMock implements BeloClient {
  private states = new Map<string, MockBeloState>();

  private state(userId: string): MockBeloState {
    let s = this.states.get(userId);
    if (!s) {
      if (userId !== LAURA_ID) throw new Error(`Usuario desconocido en el mock: ${userId}`);
      s = lauraInitialState();
      this.states.set(userId, s);
    }
    return s;
  }

  // Vuelve a los datos iniciales de Laura (lo usa el panel de demo)
  reset(userId: string = LAURA_ID): void {
    this.states.delete(userId);
  }

  async getBalances(userId: string): Promise<Balance[]> {
    return structuredClone(this.state(userId).balances);
  }

  async listTransactions(userId: string, since?: string): Promise<Tx[]> {
    const txs = this.state(userId).transactions;
    const filtered = since ? txs.filter((t) => Date.parse(t.at) >= Date.parse(since)) : txs;
    return structuredClone(filtered);
  }

  async listContacts(userId: string): Promise<Contact[]> {
    return structuredClone(this.state(userId).contacts);
  }

  async previewTransfer(_input: TransferInput): Promise<Preview> {
    throw new Error('BeloMock.previewTransfer todavía no está implementado (H-02)');
  }

  async getTransaction(_ref: string): Promise<Tx> {
    throw new Error('BeloMock.getTransaction todavía no está implementado (H-02)');
  }
}
