// Contactos y registro de los movimientos del agente (dom 29, tarde):
// - A quien el agente le paga con aprobación queda en los contactos, y "mis contactos" o "¿cuál es el belotag
//   de mamá?" lo devuelven con el último envío.
// - Cada movimiento del agente queda en la tabla de movimientos (Supabase o memoria) con un nombre legible, y
//   los envíos cuentan como gasto en el resumen. Los cambios de moneda no.
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getDashboard } from '@/lib/dashboard/data';
import { syncHistory } from '@/lib/dashboard/sync';
import { currentDemoKey, memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { historyStore } from '@/lib/db/history-store';
import { getOrchestrator } from '@/lib/orchestrator';

const storage = memoryStorage();
const GLOBALS = ['beloMock', 'beloMcp', 'demoClockMs', 'demoWatcher', 'orchestratorShared', 'notifier'];
async function paso<T>(fn: () => Promise<T>): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  for (const k of GLOBALS) delete g[k];
  return withDemoState(fn, storage);
}
const escribe = (text: string) =>
  paso(async () => (await processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() })).reply);

// "sí, adelante" y la aprobación con el código del correo simulado
async function apruebaLoPendiente(): Promise<void> {
  const r = await escribe('sí, adelante');
  const ref = /\/aprobar\/(op-[a-z0-9]+)/.exec(r)?.[1];
  expect(ref, r).toBeTruthy();
  const res = await paso(async () => getOrchestrator().approveOperation(ref!, getBeloMock().getApprovalCode(ref!)!));
  expect(res.ok).toBe(true);
}

describe('contactos y registro de los movimientos del agente', () => {
  beforeEach(() => paso(resetDemo));

  it('"mis contactos" y "¿cuál es el belotag de mamá?" muestran el último envío', async () => {
    await escribe('mándale 50 mil a mamá');
    await apruebaLoPendiente();
    const lista = await escribe('mis contactos');
    expect(lista).toContain('Tus contactos de Belo:');
    expect(lista).toMatch(/Mamá: @mama-gomez · último envío \$50\.000 el/);
    expect(lista).toContain('Sofi: @sofi');
    const una = await escribe('¿Cuál es el belotag de mamá?');
    expect(una).toMatch(/^Mamá: @mama-gomez · último envío \$50\.000/);
    expect(await escribe('cual es el belotag de pedro')).toContain('No tengo a «pedro»');
  });

  it('si se pagó a un belotag que ya no estaba en contactos, queda guardado otra vez', async () => {
    await paso(async () => void getBeloMock().addContact(FRANCISCO_ID, { name: 'Juan Felipe', belotag: '@juanfe' }));
    await escribe('mándale 30 mil a Juan Felipe');
    // Lo borra mientras la propuesta espera; al aprobar, el pago lo vuelve a guardar
    await paso(async () => void getBeloMock().removeContact(FRANCISCO_ID, '@juanfe'));
    await apruebaLoPendiente();
    const contactos = await paso(async () => getBeloMock().listContacts(FRANCISCO_ID));
    expect(contactos).toContainEqual(expect.objectContaining({ name: 'Juan Felipe', belotag: '@juanfe' }));
  });

  it('el envío del agente queda en movimientos con su nombre y cuenta como gasto en el resumen', async () => {
    await escribe('mándale 50 mil a mamá');
    await apruebaLoPendiente();
    const rows = await paso(async () => syncHistory(currentDemoKey(), historyStore()));
    const envio = rows.find((r) => r.origen === 'agente' && r.operacion === 'transfer');
    expect(envio).toMatchObject({ descripcion: 'Envío a Mamá', tipo: 'gasto', monto: '50000.00', estado: 'success', contraparte: '@mama-gomez' });
    const dash = await paso(async () => getDashboard(FRANCISCO_ID));
    expect(dash.movements).toContainEqual(expect.objectContaining({ description: 'Envío a Mamá', kind: 'gasto', amount: '50000.00' }));
  });

  it('un cambio de dólares a pesos queda en movimientos pero no es gasto', async () => {
    await escribe('cambia 10 dólares a pesos');
    await apruebaLoPendiente();
    const rows = await paso(async () => syncHistory(currentDemoKey(), historyStore()));
    expect(rows.some((r) => r.origen === 'agente' && r.operacion === 'swap' && r.estado === 'success')).toBe(true);
    const dash = await paso(async () => getDashboard(FRANCISCO_ID));
    expect(dash.movements.some((m) => m.description.startsWith('Conversión'))).toBe(false);
  });
});
