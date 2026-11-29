// D26: historial de pagos, bitácora y metas en sus tablas (aquí con el almacén en memoria, misma interfaz).
import { beforeEach, describe, expect, it } from 'vitest';
import type { Tx } from '@/lib/belo';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { AGENT_OP_PREFIX } from '@/lib/belo/mock';
import { currentDemoKey, memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { memoryHistoryStore } from '@/lib/db/history-store';
import { getOrchestrator } from '@/lib/orchestrator';
import { resetDemo } from '@/app/panel/demo';
import { addKeywords } from './category-store';
import { EXAMPLE_ID_PREFIX, EXAMPLE_START_PESOS } from './history';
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

  it('el historial de ejemplo son filas marcadas como ejemplo, en su moneda y en pesos', () => {
    const rows = exampleMovements('francisco');
    expect(rows.length).toBeGreaterThan(250);
    expect(rows.every((r) => r.origen === 'ejemplo' && r.estado === 'success' && r.id.startsWith(EXAMPLE_ID_PREFIX))).toBe(true);
    // El pago de Northwind llega en dólares cada mes (el de noviembre llega en la demo) y se pasa a pesos
    const northwind = rows.filter((r) => r.descripcion === 'Pago Northwind');
    expect(northwind).toHaveLength(10);
    expect(northwind.every((r) => r.moneda === 'USDT' && r.fuente === 'trabajo' && Number(r.monto_cop) > Number(r.monto) * 3900)).toBe(true);
    // Los cambios de moneda y los envíos a su otra cuenta no llevan categoría
    expect(rows.filter((r) => r.operacion !== 'transfer').every((r) => r.categoria === null)).toBe(true);
    expect(rows.filter((r) => r.operacion === 'swap')).toHaveLength(10);
  });

  it('el ejemplo sigue la historia de Francisco', () => {
    const rows = exampleMovements('francisco');
    const arriendos = rows.filter((r) => r.descripcion === 'Arriendo (parte de Francisco)');
    expect(arriendos).toHaveLength(11);
    expect(arriendos.every((r) => r.monto === '1100000.00' && r.contraparte === '@daniel-apto' && r.categoria === 'casa')).toBe(true);
    expect(rows.filter((r) => r.contraparte === '@sofi').every((r) => r.fuente === 'otros')).toBe(true);
    expect(rows.find((r) => r.descripcion === 'Declaración de renta (DIAN)')).toMatchObject({ categoria: 'imprevistos', fecha: expect.stringMatching(/^2026-08/) });
    // El internet de noviembre vence el 30 y la administración de noviembre llega en la demo (28 nov)
    expect(rows.filter((r) => r.descripcion === 'Internet Conexión Hogar')).toHaveLength(10);
    expect(rows.some((r) => r.fecha >= '2026-11-28')).toBe(false);
  });

  it('el saldo en pesos del ejemplo nunca queda negativo (lo que sobra va a Bancolombia)', () => {
    const rows = [...exampleMovements('francisco')].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
    let pesos = EXAMPLE_START_PESOS;
    for (const r of rows) {
      if (r.operacion === 'swap') pesos += Number(r.monto_cop);
      else if (r.moneda === 'COLt') pesos += r.tipo === 'ingreso' ? Number(r.monto) : -Number(r.monto);
      expect(pesos).toBeGreaterThanOrEqual(0);
    }
  });

  it('si el ejemplo cambió, el viejo se borra y se siembra el nuevo', async () => {
    const store = memoryHistoryStore();
    await store.addMovements('s:v', [{ ...exampleMovements('s:v')[0], id: 'hist-1' }]);
    const rows = await syncHistory('s:v', store);
    expect(rows.some((r) => r.id === 'hist-1')).toBe(false);
    expect(await store.countExample('s:v')).toBe(exampleMovements('s:v').length);
  });

  it('si Francisco cambia sus categorías, las filas guardadas se ponen al día', async () => {
    const store = memoryHistoryStore();
    await syncHistory('s:k', store);
    addKeywords('salud', ['netflix']);
    const rows = await syncHistory('s:k', store);
    expect(rows.filter((r) => r.descripcion === 'Netflix').every((r) => r.categoria === 'salud')).toBe(true);
    expect((await store.listMovements('s:k')).filter((r) => r.descripcion === 'Netflix').every((r) => r.categoria === 'salud')).toBe(true);
  });
});

describe('sincronizar la demo con sus tablas', () => {
  it('siembra el ejemplo una sola vez y refleja los movimientos de Belo', async () => {
    const store = memoryHistoryStore();
    await syncHistory('s:a', store);
    await syncHistory('s:a', store);
    const rows = await store.listMovements('s:a');
    expect(await store.countExample('s:a')).toBe(exampleMovements('s:a').length);
    expect(rows.filter((r) => r.origen === 'belo').map((r) => r.descripcion).sort()).toEqual(['Administración y servicios del apto', 'Pago ilustraciones (proyecto aparte)']);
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
    expect(head).toBe('fecha,descripcion,tipo,monto,moneda,monto_en_pesos,categoria_o_fuente,contraparte,estado,origen,operacion');
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(row).toContain('ingreso,1800.00,USDT,7200000.00');
    expect(row.endsWith('Hecho,Belo,transferencia')).toBe(true);
  });
});
