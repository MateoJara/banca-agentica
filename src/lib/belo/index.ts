// Punto de entrada: los demás módulos importan `getBelo()` y nunca el mock directamente.
// BELO_MODE:
//   mock (por defecto) → el Belo simulado, llamado directo.
//   mcp                → el mismo Belo simulado, pero por MCP con las herramientas de Belo (belo_get_balances,
//                        belo_preview_transfer, belo_confirm_transfer...). Es el camino que usaría Belo real.
// No lanza nada al importar, así `npm run dev` corre sin llaves.
import { nowIso } from '@/lib/watcher/clock';
import { registerDemoPart } from '@/lib/db/demo-state';
import { BeloMcpClient } from './mcp-client';
import { createBeloMcpServer } from './mcp-server';
import { BeloMock, type BeloMockDump } from './mock';
import type { BeloClient } from './types';

export type { Balance, BeloClient, Contact, FxRate, Preview, TransferInput, Tx } from './types';
export { FRANCISCO_ID } from './francisco';
export { AGENT_OP_PREFIX, MOCK_COLT_PER_USDT, PREVIEW_TTL_MS, type ApproveResult, type ExternalTxInput } from './mock';
export { createBeloMcpServer } from './mcp-server';

// Una sola instancia por proceso, para que el estado del mock se comparta entre peticiones
const globalForBelo = globalThis as unknown as { beloMock?: BeloMock; beloMcp?: BeloMcpClient };

export function getBeloMock(): BeloMock {
  // El mock usa el reloj simulado: los previews vencen en hora de la demo
  globalForBelo.beloMock ??= new BeloMock(nowIso);
  return globalForBelo.beloMock;
}

// Estado compartido entre instancias (lib/db/demo-state)
registerDemoPart('belo', {
  dump: () => getBeloMock().dumpState(),
  load: (data) => getBeloMock().loadState(data as BeloMockDump | undefined),
});

export function getBelo(): BeloClient {
  const mode = process.env.BELO_MODE ?? 'mock';
  if (mode === 'mock') return getBeloMock();
  if (mode === 'mcp') {
    // getBeloMock se pasa como función: cada petición carga el estado de nuevo
    globalForBelo.beloMcp ??= BeloMcpClient.inProcess(() => createBeloMcpServer(getBeloMock));
    return globalForBelo.beloMcp;
  }
  throw new Error(`BELO_MODE=${mode} no existe; usa mock o mcp`);
}
