// BeloClient que habla MCP. Llama a las herramientas del MCP de Belo (belo_get_balances,
// belo_preview_transfer, belo_confirm_transfer, belo_get_transaction...). En la demo el servidor MCP es el
// Belo simulado, conectado en el mismo proceso: así comparte el estado cargado por withDemoState.
// Con Belo real solo cambia el transporte (HTTP a https://b2b.belo.app/mcp con el token OAuth).
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Balance, BeloClient, Contact, FxRate, Preview, TransferInput, Tx } from './types';

type ToolContent = { content?: { type: string; text?: string }[]; isError?: boolean };

export class BeloMcpClient implements BeloClient {
  private ready?: Promise<Client>;

  // `connect` arma el cliente MCP conectado; se llama una sola vez y se reutiliza
  constructor(private connect: () => Promise<Client>) {}

  // Cliente conectado a un servidor MCP en el mismo proceso
  static inProcess(server: () => McpServer): BeloMcpClient {
    return new BeloMcpClient(async () => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      await server().connect(serverSide);
      const client = new Client({ name: 'banca-agentica', version: '0.1.0' });
      await client.connect(clientSide);
      return client;
    });
  }

  private async call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    // Si la conexión falla, se olvida para reintentar en la próxima llamada
    this.ready ??= this.connect().catch((e) => {
      this.ready = undefined;
      throw e;
    });
    const client = await this.ready;
    const res = (await client.callTool({ name, arguments: args })) as ToolContent;
    const text = res.content?.find((c) => c.type === 'text')?.text ?? '';
    if (res.isError) throw new Error(text || `Belo respondió un error en ${name}`);
    return JSON.parse(text) as T;
  }

  // Este cliente actúa sobre la cuenta conectada (como el MCP de Belo): userId no viaja.
  async getBalances(_userId: string): Promise<Balance[]> {
    return (await this.call<{ balances: Balance[] }>('belo_get_balances')).balances;
  }

  async getFxRate(_userId: string): Promise<FxRate> {
    return (await this.call<{ fx: FxRate }>('belo_get_fx_rate')).fx;
  }

  async listTransactions(_userId: string, since?: string): Promise<Tx[]> {
    return (await this.call<{ transactions: Tx[] }>('belo_list_transactions', since ? { since } : {})).transactions;
  }

  async listContacts(_userId: string): Promise<Contact[]> {
    return (await this.call<{ contacts: Contact[] }>('belo_list_contacts')).contacts;
  }

  // Cotiza y confirma: la operación queda esperando que la persona apruebe en Belo
  async previewTransfer(input: TransferInput): Promise<Preview> {
    const { amount, currency } = input.amount;
    const { preview } =
      input.kind === 'convert'
        ? await this.call<{ preview: Preview }>('belo_preview_swap', {
            amount,
            from: currency,
            to: input.to.currency,
            reference: input.idemKey,
          })
        : await this.call<{ preview: Preview }>('belo_preview_transfer', {
            amount,
            currency,
            belotag: input.to.belotag,
            reference: input.idemKey,
          });
    await this.call(input.kind === 'convert' ? 'belo_confirm_swap' : 'belo_confirm_transfer', { ref: preview.beloRef });
    return preview;
  }

  async getTransaction(ref: string): Promise<Tx> {
    return (await this.call<{ transaction: Tx }>('belo_get_transaction', { id: ref })).transaction;
  }
}
