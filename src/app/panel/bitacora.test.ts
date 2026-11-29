import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator } from '@/lib/orchestrator';
import { getBitacora, RULE_LABEL, STATUS_LABEL, toCsv } from './bitacora';
import { resetDemo } from './demo';

const draft: ProposalDraft = {
  userId: FRANCISCO_ID,
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '100000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: { available: '1371400.00', cushion: '300000' },
  calculation: '1.371.400 - 300.000 = 1.071.400 × 50% = 535.700',
  balanceAfter: { amount: '1271400.00', currency: 'COLt' },
  idemKey: 'francisco:idle_balance:test-bitacora',
};

describe('bitácora del panel (H-24)', () => {
  beforeEach(async () => {
    await resetDemo();
  });

  it('está vacía al empezar la demo', () => {
    expect(getBitacora()).toEqual([]);
  });

  it('muestra la propuesta que creó el orquestador, y Reiniciar la borra', async () => {
    const created = getOrchestrator().createProposal(draft);
    expect(created).not.toBeNull();

    const log = getBitacora();
    expect(log[0].proposal).toMatchObject({ id: created!.id, ruleType: 'idle_balance', status: 'proposed' });

    await resetDemo();
    expect(getBitacora()).toEqual([]);
  });

  it('tiene texto para cada regla y cada estado', () => {
    for (const label of [...Object.values(RULE_LABEL), ...Object.values(STATUS_LABEL)]) {
      expect(label.length).toBeGreaterThan(0);
    }
  });
});

describe('toCsv', () => {
  const entry = (calc: string, status: 'success' | 'rejected', withOp = true) =>
    ({
      proposal: {
        id: 'p1',
        ruleType: 'idle_balance',
        amount: { amount: '450000.00', currency: 'COLt' },
        to: { currency: 'USDT' },
        calculation: calc,
        status,
        expiresAt: '2026-11-28T10:15:00-05:00',
      },
      operation: withOp ? { beloRef: 'BL-1', status, updatedAt: '2026-11-28T10:05:00-05:00' } : undefined,
    }) as never;

  it('encabezado y una fila por propuesta', () => {
    const csv = toCsv([entry('1.200.000 - 300.000', 'success')]);
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('fecha,regla,monto,moneda,estado,destino,referencia_belo,calculo');
    expect(lines[1]).toBe('2026-11-28T10:05:00-05:00,Saldo ocioso,450000.00,COLt,Hecha,USDT,BL-1,1.200.000 - 300.000');
  });
  it('escapa comillas y comas, y neutraliza fórmulas', () => {
    expect(toCsv([entry('=SUMA(A1)', 'success')])).toContain("'=SUMA(A1)");
    expect(toCsv([entry('a, "b"', 'success')])).toContain('"a, ""b"""');
  });
  it('una propuesta rechazada con operación en Belo sale como Cancelada', () => {
    expect(toCsv([entry('x', 'rejected')])).toContain(',Cancelada,');
    expect(toCsv([entry('x', 'rejected', false)])).toContain(',Rechazada,');
  });
});
