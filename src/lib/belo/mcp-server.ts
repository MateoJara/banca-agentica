// Belo simulado expuesto como servidor MCP, con los mismos nombres de herramientas del MCP de Belo
// (docs/belo-mcp.md). La app lo usa por MCP (BELO_MODE=mcp) igual que usaría https://b2b.belo.app/mcp:
// pasar a Belo real es cambiar la dirección del MCP y el token. Los datos son los de Francisco (ficticios).
// Como el MCP de Belo, actúa sobre una sola cuenta y no mueve plata sin aprobación: confirmar deja la
// operación en awaiting_approval hasta que Francisco apruebe en la pantalla tipo Belo (/aprobar).
import { randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { FRANCISCO_ID } from './francisco';
import type { BeloMock } from './mock';

const DECIMAL = /^\d+(\.\d{1,2})?$/;
const CURRENCY = z.enum(['COLt', 'USDT']);

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

// Toda respuesta va como texto JSON (montos como string decimal, nunca number)
function ok(data: unknown): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data) }] };
}

function fail(e: unknown): ToolResult {
  return { content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true };
}

async function safe(fn: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return ok(await fn());
  } catch (e) {
    return fail(e);
  }
}

// `mock` es una función porque en cada petición el estado se carga de nuevo (lib/db/demo-state)
export function createBeloMcpServer(mock: () => BeloMock, userId: string = FRANCISCO_ID): McpServer {
  const server = new McpServer({ name: 'belo-simulado', version: '0.1.0' });
  const readOnly = { readOnlyHint: true, openWorldHint: false };

  server.registerTool(
    'belo_get_balances',
    {
      description: 'Saldo disponible por moneda, tasa de rendimiento anual (yield.rate) y lo ganado (earned).',
      annotations: readOnly,
    },
    () => safe(async () => ({ balances: await mock().getBalances(userId) })),
  );

  // Solo del simulador: en Belo real la tasa sale de una cotización con belo_preview_swap
  server.registerTool(
    'belo_get_fx_rate',
    {
      description: 'Pesos por 1 USDT ahora (copPerUsdt) y el promedio de los últimos 30 días (avg30d).',
      annotations: readOnly,
    },
    () => safe(async () => ({ fx: await mock().getFxRate(userId) })),
  );

  server.registerTool(
    'belo_list_transactions',
    {
      description: 'Movimientos de la cuenta, del más antiguo al más reciente. `since` filtra desde una fecha ISO.',
      inputSchema: { since: z.string().datetime({ offset: true }).optional() },
      annotations: readOnly,
    },
    ({ since }) => safe(async () => ({ transactions: await mock().listTransactions(userId, since) })),
  );

  server.registerTool(
    'belo_get_transaction',
    {
      description: 'Estado de una transacción: awaiting_approval, pending, success o failed.',
      inputSchema: { id: z.string().min(1).max(64) },
      annotations: readOnly,
    },
    ({ id }) => safe(async () => ({ transaction: await mock().getTransaction(id) })),
  );

  server.registerTool(
    'belo_list_contacts',
    { description: 'Libreta de contactos con su belotag.', annotations: readOnly },
    () => safe(async () => ({ contacts: await mock().listContacts(userId) })),
  );

  server.registerTool(
    'belo_get_transfer_networks',
    {
      description: 'Redes por moneda con su comisión y mínimo. BELOTAG (de Belo a Belo) no cobra ni tiene mínimo.',
      inputSchema: { currency: CURRENCY },
      annotations: readOnly,
    },
    ({ currency }) => safe(async () => ({ currency, networks: [{ network: 'BELOTAG', fee: '0.00', minimum: '0.00' }] })),
  );

  server.registerTool(
    'belo_preview_transfer',
    {
      description:
        'Cotiza una transferencia por BELOTAG. No mueve plata. Devuelve la referencia, la comisión, lo que se ' +
        'descuenta de cada saldo (debits) y cuándo vence. Se ejecuta con belo_confirm.',
      inputSchema: {
        amount: z.string().regex(DECIMAL),
        currency: CURRENCY,
        belotag: z.string().regex(/^@[\w.-]{1,40}$/),
        reference: z.string().max(120).optional(), // evita cotizar dos veces lo mismo
      },
    },
    ({ amount, currency, belotag, reference }) =>
      safe(async () => ({
        preview: await mock().previewTransfer({
          userId,
          kind: 'transfer_belotag',
          amount: { amount, currency },
          to: { belotag },
          // Sin reference, cada cotización es nueva (como en Belo, que no recibe llave del cliente)
          idemKey: reference ?? `${userId}:mcp:${randomUUID()}`,
        }),
      })),
  );

  server.registerTool(
    'belo_preview_swap',
    {
      description: 'Cotiza una conversión entre monedas (por ejemplo COLt a USDT). No mueve plata. Se ejecuta con belo_confirm.',
      inputSchema: {
        amount: z.string().regex(DECIMAL),
        from: CURRENCY,
        to: CURRENCY,
        reference: z.string().max(120).optional(),
      },
    },
    ({ amount, from, to, reference }) =>
      safe(async () => ({
        preview: await mock().previewTransfer({
          userId,
          kind: 'convert',
          amount: { amount, currency: from },
          to: { currency: to },
          idemKey: reference ?? `${userId}:mcp:${randomUUID()}`,
        }),
      })),
  );

  // Mismos nombres que el MCP real de Belo: un confirm por tipo de operación
  for (const [name, what] of [
    ['belo_confirm_transfer', 'un envío por belotag (belo_preview_transfer)'],
    ['belo_confirm_swap', 'un cambio de moneda (belo_preview_swap)'],
  ] as const) {
    server.registerTool(
      name,
      {
        description:
          `Confirma la cotización de ${what}. La operación queda en awaiting_approval hasta que la persona ` +
          'la apruebe en Belo con el código; después se consulta con belo_get_transaction.',
        inputSchema: { ref: z.string().min(1).max(64) },
      },
      ({ ref }) => safe(async () => ({ transaction: await mock().confirm(ref) })),
    );
  }

  return server;
}
