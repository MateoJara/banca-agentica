import { beforeEach, describe, expect, it } from 'vitest';
import { LAURA_ID } from '@/lib/belo';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator } from '@/lib/orchestrator';
import { getBitacora, RULE_LABEL, STATUS_LABEL } from './bitacora';
import { resetDemo } from './demo';

const draft: ProposalDraft = {
  userId: LAURA_ID,
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '100000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: { available: '1371400.00', cushion: '300000' },
  calculation: '1.371.400 - 300.000 = 1.071.400 × 50% = 535.700',
  balanceAfter: { amount: '1271400.00', currency: 'COLt' },
  idemKey: 'laura:idle_balance:test-bitacora',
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
