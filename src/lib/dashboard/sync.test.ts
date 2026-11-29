// D26: historial de pagos, bitácora y metas en sus tablas (aquí con el almacén en memoria, misma interfaz).
import { beforeEach, describe, expect, it } from 'vitest';
import type { Tx } from '@/lib/belo';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { AGENT_OP_PREFIX } from '@/lib/belo/mock';
import { currentDemoKey, memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { memoryHistoryStore } from '@/lib/db/history-store';
import { getOrchestrator } from '@/lib/orchestrator';
import { resetDemo } from '@/app/panel/demo';
import { exampleMovements, movementFromTx, syncHistory, syncLive } from './sync';
import { paymentsCsv } from './payments';

beforeEach(async () => {
  await resetDemo();
});

const tx: Tx = {
  id: 'tx-9', type: 'transfer', direction: 'in', amount: { amount: '1800.00', currency: 'USDT' },
  counterparty: '@cliente', description: 'Pago proyecto en dólares', status: 'success', at: '2026-11-28T10:00:00-05:00',
};

describe('filas del historial de pagos', () => {
  it('un ingreso en dólares guarda su moneda y su valor en pesos', () => {
    expect(movementFromTx('s:x', tx, '4200')).toMatchObject({
      demo_key: 's:x', id: 'tx-9', tipo: 'ingreso', monto: '1800.00', moneda: 'USDT', monto_cop: '7560000.00',
      fuente: 'trabajo', categoria: null, origen: 'belo', estado: 'success', contraparte: '@cliente',
    });
  });

  it('un gasto lleva categoría y las operaciones del agente quedan como origen "agente"', () => {
    const gasto = movementFromTx('francisco', { ...tx, id: `${AGENT_OP_PREFIX}1`, direction: 'out', description: 'Mercado Carulla', amount: { amount: '85000.00', currency: 'COLt' } }, '4000');
    expect(gasto).toMatchObject({ tipo: 'gasto', categoria: 'comida', fuente: null, origen: 'agente', monto_cop: '85000.00' });
  });

  it('el historial de ejemplo son filas en pesos marcadas como ejemplo', () => {
    const rows = exampleMovements('francisco');
    expect(rows.length).toBeGreaterThan(200);
    expect(rows.every((r) => r.origen === 'ejemplo' && r.moneda === 'COLt' && r.estado === 'success')).toBe(true);
  });
});

describe('sincronizar la demo con sus tablas', () => {
  it('siembra el ejemplo una sola vez y refleja los movimientos de Belo', async () => {
    const store = memoryHistoryStore();
    await syncHistory('s:a', store);
    await syncHistory('s:a', store);
    const rows = await store.listMovements('s:a');
    expect(await store.countExample('s:a')).toBe(exampleMovements('s:a').length);
    expect(rows.filter((r) => r.origen === 'belo').map((r) => r.descripcion).sort()).toEqual(['Arriendo habitación', 'Pago proyecto de marca']);
    expect(rows[0].fecha >= rows.at(-1)!.fecha).toBe(true); // lo más nuevo primero
  });

  it('un gasto nuevo aparece y, al reiniciar la demo, lo que ya no existe se borra', async () => {
    const store = memoryHistoryStore();
    getBeloMock().addTransaction(FRANCISCO_ID, { direction: 'out', amount: { amount: '85000.00', currency: 'COLt' }, description: 'Mercado Carulla', at: '2026-11-28T12:00:00-05:00' });
    await syncLive('s:b', store);
    expect((await store.listMovements('s:b')).some((r) => r.descripcion === 'Mercado Carulla')).toBe(true);
    await resetDemo();
    await syncLive('s:b', store);
    expect((await store.listMovements('s:b')).some((r) => r.descripcion === 'Mercado Carulla')).toBe(false);
  });

  it('cada demo tiene sus propias filas', async () => {
    const store = memoryHistoryStore();
    await syncHistory('s:1', store);
    await syncLive('s:2', store);
    expect(await store.countExample('s:2')).toBe(0);
    expect((await store.listMovements('s:2')).length).toBe(2);
  });

  it('la bitácora y las metas también quedan en sus tablas', async () => {
    const store = memoryHistoryStore();
    getOrchestrator().createProposal({
      userId: FRANCISCO_ID, ruleType: 'manual_transfer', action: 'transfer_belotag', amount: { amount: '20000.00', currency: 'COLt' },
      to: { belotag: '@sofi' }, inputs: {}, calculation: 'envío', balanceAfter: { amount: '1430000.00', currency: 'COLt' }, idemKey: 'francisco:sync-test',
    });
    await syncLive('s:c', store);
    const ops = await store.listOperations('s:c');
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ regla: 'manual_transfer', accion: 'transfer_belotag', monto: '20000.00', destino: '@sofi', estado: 'proposed' });
    const goals = await store.listGoals('s:c');
    expect(goals.find((g) => g.nombre === 'Viaje')).toMatchObject({ saldo: '930000.00', objetivo: '3000000.00', moneda: 'COLt' });
  });
});

describe('fila de la demo dentro de withDemoState', () => {
  it('currentDemoKey dice qué fila está cargada', async () => {
    expect(await withDemoState(async () => currentDemoKey(), memoryStorage())).toBe('francisco');
    expect(currentDemoKey()).toBe('francisco');
  });
});

describe('CSV del historial de pagos', () => {
  it('trae encabezado, una fila por pago y escapa lo que Excel tomaría como fórmula', () => {
    const csv = paymentsCsv([movementFromTx('francisco', { ...tx, description: '=HYPERLINK("x")' }, '4000')]);
    const [head, row] = csv.trim().split('\r\n');
    expect(head).toBe('fecha,descripcion,tipo,monto,moneda,monto_en_pesos,categoria_o_fuente,contraparte,estado,origen');
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(row).toContain('ingreso,1800.00,USDT,7200000.00');
    expect(row.endsWith('Hecho,Belo')).toBe(true);
  });
});
