// El Belo simulado por MCP: mismas respuestas que el mock directo, y el flujo cotizar → confirmar →
// aprobar → consultar estado funciona por las herramientas de Belo.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { POST } from '@/app/api/belo-mcp/route';
import { FRANCISCO_ID } from './francisco';
import { BeloMcpClient } from './mcp-client';
import { createBeloMcpServer } from './mcp-server';
import { BeloMock } from './mock';

let mock: BeloMock;
let belo: BeloMcpClient;

beforeEach(() => {
  mock = new BeloMock();
  belo = BeloMcpClient.inProcess(() => createBeloMcpServer(() => mock));
});

describe('BeloMcpClient (en el mismo proceso)', () => {
  it('lee saldos, movimientos y contactos igual que el mock', async () => {
    expect(await belo.getBalances(FRANCISCO_ID)).toEqual(await mock.getBalances(FRANCISCO_ID));
    expect(await belo.listTransactions(FRANCISCO_ID)).toEqual(await mock.listTransactions(FRANCISCO_ID));
    expect((await belo.listContacts(FRANCISCO_ID)).map((c) => c.belotag)).toContain('@sofi');
  });

  it('lee la tasa del dólar del momento', async () => {
    mock.setFxRate(FRANCISCO_ID, '4150');
    expect(await belo.getFxRate(FRANCISCO_ID)).toMatchObject({ copPerUsdt: '4150.00', avg30d: '3950.00' });
  });

  it('cotiza y confirma una conversión, y queda esperando aprobación', async () => {
    const p = await belo.previewTransfer({
      userId: FRANCISCO_ID,
      kind: 'convert',
      amount: { amount: '450000.00', currency: 'COLt' },
      to: { currency: 'USDT' },
      idemKey: 'francisco:idle_balance:2026-11-28',
    });
    expect(p.rate).toBe('4000.00');
    expect((await belo.getTransaction(p.beloRef)).status).toBe('awaiting_approval');

    // Francisco aprueba en la pantalla tipo Belo (fuera del MCP, como en Belo real)
    await mock.approve(p.beloRef, mock.getApprovalCode(p.beloRef)!);
    expect((await belo.getTransaction(p.beloRef)).status).toBe('success');
    expect((await belo.getBalances(FRANCISCO_ID)).find((b) => b.currency === 'COLt')!.available).toBe('1000000.00');
  });

  it('un envío por belotag usa belo_preview_transfer', async () => {
    const p = await belo.previewTransfer({
      userId: FRANCISCO_ID,
      kind: 'transfer_belotag',
      amount: { amount: '50000.00', currency: 'COLt' },
      to: { belotag: '@mama-francisco' },
      idemKey: 'francisco:send:1',
    });
    expect(p.debits).toEqual([{ amount: '50000.00', currency: 'COLt' }]);
  });

  it('los errores de Belo llegan como error', async () => {
    await expect(
      belo.previewTransfer({
        userId: FRANCISCO_ID,
        kind: 'convert',
        amount: { amount: '99999999.00', currency: 'COLt' },
        to: { currency: 'USDT' },
        idemKey: 'k',
      }),
    ).rejects.toThrow(/insuficiente/);
    await expect(belo.getTransaction('op-nada')).rejects.toThrow();
  });
});

describe('/api/belo-mcp (MCP por HTTP)', () => {
  // Un cliente MCP real que habla con la ruta, sin red
  async function httpClient(headers: Record<string, string> = {}) {
    const transport = new StreamableHTTPClientTransport(new URL('http://test.local/api/belo-mcp'), {
      requestInit: { headers },
      fetch: (input, init) => POST(new Request(input as string, init as RequestInit)),
    });
    const client = new Client({ name: 'prueba', version: '0' });
    await client.connect(transport);
    return client;
  }

  it('lista las herramientas de Belo y responde belo_get_balances', async () => {
    const client = await httpClient();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(
      expect.arrayContaining(['belo_get_balances', 'belo_preview_transfer', 'belo_preview_swap', 'belo_confirm_transfer', 'belo_confirm_swap', 'belo_get_transaction']),
    );
    const res = (await client.callTool({ name: 'belo_get_balances', arguments: {} })) as {
      content: { text: string }[];
    };
    expect(JSON.parse(res.content[0].text).balances[0]).toMatchObject({ currency: 'COLt' });
    await client.close();
  });

  it('con BELO_MCP_TOKEN exige la clave', async () => {
    process.env.BELO_MCP_TOKEN = 'clave-de-prueba';
    try {
      await expect(httpClient()).rejects.toThrow();
      // Clave equivocada, del mismo largo, más corta o sin "Bearer": todas se rechazan
      for (const authorization of ['Bearer clave-de-prueBA', 'Bearer clave', 'clave-de-prueba', 'Bearer clave-de-prueba2']) {
        const res = await POST(new Request('http://test.local/api/belo-mcp', { method: 'POST', headers: { authorization } }));
        expect(res.status).toBe(401);
      }
      const client = await httpClient({ authorization: 'Bearer clave-de-prueba' });
      expect((await client.listTools()).tools.length).toBeGreaterThan(0);
      await client.close();
    } finally {
      delete process.env.BELO_MCP_TOKEN;
    }
  });
});
