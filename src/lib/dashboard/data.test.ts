// El resumen con el estado de la demo: historial de ejemplo + Belo simulado + presupuesto de las reglas.
import Decimal from 'decimal.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { getBeloMock, FRANCISCO_ID, type Tx } from '@/lib/belo';
import { AGENT_OP_PREFIX } from '@/lib/belo/mock';
import { updateRules } from '@/lib/rules/store';
import { resetDemo } from '@/app/panel/demo';
import { getDashboard, toDashTx } from './data';

beforeEach(async () => {
  await resetDemo();
});

const base: Tx = {
  id: 'tx-x',
  type: 'transfer',
  direction: 'out',
  amount: { amount: '50000.00', currency: 'COLt' },
  description: 'Taxi',
  status: 'success',
  at: '2026-11-28T10:00:00-05:00',
};

describe('toDashTx', () => {
  it('un gasto en pesos queda igual y un ingreso en dólares pasa a pesos con la tasa', () => {
    expect(toDashTx(base, '4000')).toMatchObject({ amount: '50000.00', kind: 'gasto', description: 'Taxi' });
    expect(toDashTx({ ...base, direction: 'in', amount: { amount: '1800.00', currency: 'USDT' } }, '4200')).toMatchObject({
      amount: '7560000.00',
      kind: 'ingreso',
    });
  });

  it('deja por fuera lo que no es gasto ni ingreso: pendientes y cambios de moneda (también los del agente)', () => {
    expect(toDashTx({ ...base, status: 'pending' }, '4000')).toBeNull();
    expect(toDashTx({ ...base, type: 'swap' }, '4000')).toBeNull();
    expect(toDashTx({ ...base, id: `${AGENT_OP_PREFIX}123`, type: 'swap' }, '4000')).toBeNull();
  });

  it('un envío o pago que hizo el agente con aprobación sí es gasto (la plata salió de la cuenta)', () => {
    expect(toDashTx({ ...base, id: `${AGENT_OP_PREFIX}123`, type: 'transfer', direction: 'out' }, '4000')).toMatchObject({ kind: 'gasto' });
  });

  it('sin descripción usa la contraparte', () => {
    expect(toDashTx({ ...base, description: undefined, counterparty: '@sofi' }, '4000')?.description).toBe('@sofi');
  });
});

describe('getDashboard', () => {
  it('suma los movimientos del Belo simulado al historial de ejemplo', async () => {
    const before = await getDashboard(FRANCISCO_ID);
    expect(before.movements.some((m) => !m.example)).toBe(true); // los dos movimientos iniciales del mock
    getBeloMock().addTransaction(FRANCISCO_ID, {
      direction: 'out',
      amount: { amount: '120000.00', currency: 'COLt' },
      description: 'Mercado Carulla',
      at: '2026-11-28T12:00:00-05:00',
    });
    const after = await getDashboard(FRANCISCO_ID);
    expect(new Decimal(after.kpis.spent).minus(before.kpis.spent).toFixed(2)).toBe('120000.00');
    const nov = (d: typeof after) => d.months.find((m) => m.key === '2026-11')!;
    expect(new Decimal(nov(after).byCategory.comida).minus(nov(before).byCategory.comida).toFixed(2)).toBe('120000.00');
    expect(after.movements[0]).toMatchObject({ description: 'Mercado Carulla', category: 'comida' });
  });

  it('el presupuesto sale de la regla de reparto y sigue lo que Francisco cambie en /reglas', async () => {
    expect((await getDashboard(FRANCISCO_ID)).budget).toBe('3000000.00');
    expect(updateRules(FRANCISCO_ID, { monthlyPesos: '3500000' })).toMatchObject({ ok: true });
    expect((await getDashboard(FRANCISCO_ID)).budget).toBe('3500000.00');
  });

  it('sin aprobaciones el agente no ha apartado nada', async () => {
    expect((await getDashboard(FRANCISCO_ID)).kpis.savedByAgent).toBe('0.00');
  });
});
