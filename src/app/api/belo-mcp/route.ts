// El Belo simulado de Francisco como servidor MCP por HTTP (Streamable HTTP, sin sesión).
// Cualquier cliente MCP (Claude Desktop, un inspector, el jurado) puede conectarse a
// https://banca-agentica-sandy.vercel.app/api/belo-mcp y usar las mismas herramientas que el MCP de Belo.
// Si BELO_MCP_TOKEN está definido, exige `Authorization: Bearer <token>`.
// La app no usa esta ruta: se conecta en el mismo proceso (lib/belo/mcp-client) para compartir el estado.
import { createHash, timingSafeEqual } from 'node:crypto';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createBeloMcpServer, getBeloMock } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';

export const dynamic = 'force-dynamic';

// Compara en tiempo constante (como las firmas de los webhooks): se comparan los hash, que siempre
// tienen el mismo largo, así la respuesta no deja adivinar la clave letra por letra.
function sameSecret(a: string, b: string): boolean {
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}

function authorized(req: Request): boolean {
  const token = process.env.BELO_MCP_TOKEN;
  if (!token) return true;
  return sameSecret(req.headers.get('authorization') ?? '', `Bearer ${token}`);
}

async function handle(req: Request): Promise<Response> {
  if (!authorized(req)) {
    return new Response(JSON.stringify({ error: 'unauthenticated' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  try {
    // Cada petición carga el estado de la demo, atiende la llamada MCP y guarda lo que cambió
    return await withDemoState(async () => {
      const server = createBeloMcpServer(getBeloMock);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined, // sin sesión: en Vercel cada petición puede caer en otra instancia
        enableJsonResponse: true,
      });
      await server.connect(transport);
      const res = await transport.handleRequest(req);
      // Se lee la respuesta completa aquí adentro, para que el estado se guarde con la operación ya hecha
      const body = await res.text();
      await server.close();
      return new Response(body, { status: res.status, headers: res.headers });
    });
  } catch (err) {
    console.error('[api/belo-mcp]', err);
    return new Response(JSON.stringify({ error: 'internal_error' }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
