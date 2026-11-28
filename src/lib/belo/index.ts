// Punto de entrada: los demás módulos importan `getBelo()` y nunca el mock directamente.
// BELO_MODE=mock (por defecto) o mcp (pendiente). No lanza nada al importar, así `npm run dev` corre sin llaves.
import { nowIso } from '@/lib/watcher/clock';
import { registerDemoPart } from '@/lib/db/demo-state';
import { BeloMock, type BeloMockDump } from './mock';
import type { BeloClient } from './types';

export type { Balance, BeloClient, Contact, Preview, TransferInput, Tx } from './types';
export { LAURA_ID } from './laura';
export { AGENT_OP_PREFIX, MOCK_COLT_PER_USDT, PREVIEW_TTL_MS, type ApproveResult, type ExternalTxInput } from './mock';

// Una sola instancia por proceso, para que el estado del mock se comparta entre peticiones
const globalForBelo = globalThis as unknown as { beloMock?: BeloMock };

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
  throw new Error(`BELO_MODE=${mode} todavía no está disponible; usa BELO_MODE=mock`);
}
