// Exportar la bitácora a CSV (/historial).
import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator } from '@/lib/orchestrator';
import { resetDemo } from '@/app/panel/demo';
import { GET } from './route';

const draft: ProposalDraft = {
  userId: FRANCISCO_ID,
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '450000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: {},
  calculation: '1.200.000 - 300.000 = 900.000 × 50% = 450.000',
  balanceAfter: { amount: '1000000.00', currency: 'COLt' },
  idemKey: 'francisco:idle_balance:prueba-csv',
};

beforeEach(async () => {
  await resetDemo();
});

describe('GET /api/historial', () => {
  it('descarga un CSV con BOM (para que Excel lea las tildes) y sin caché', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toContain('attachment; filename="bitacora-banca-agentica.csv"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });

  it('sin operaciones solo trae el encabezado; con una propuesta, una fila', async () => {
    const lines = async () => (await (await GET()).text()).replace(/^﻿/, '').trim().split('\r\n');
    expect(await lines()).toEqual(['fecha,regla,monto,moneda,estado,destino,referencia_belo,calculo']);
    getOrchestrator().createProposal(draft);
    const rows = await lines();
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain('Saldo ocioso,450000.00,COLt,Propuesta,USDT');
  });
});
