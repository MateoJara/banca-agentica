// Issue #7: una sola instancia compartida y latestProposal para "por qué".
import { describe, expect, it } from 'vitest';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator, resetOrchestrator } from './index';

const draft = (idemKey: string): ProposalDraft => ({
  userId: 'francisco',
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '100000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: {},
  calculation: '',
  balanceAfter: { amount: '1350000.00', currency: 'COLt' },
  idemKey,
});

describe('getOrchestrator', () => {
  it('devuelve siempre la misma instancia', () => {
    expect(getOrchestrator()).toBe(getOrchestrator());
  });

  it('latestProposal devuelve la más reciente aunque ya no esté pendiente', async () => {
    resetOrchestrator();
    const orch = getOrchestrator();
    expect(orch.latestProposal('francisco')).toBeUndefined();
    orch.createProposal(draft('a'));
    const b = orch.createProposal(draft('b'))!;
    await orch.answerProposal('francisco', 3); // rechaza la b
    expect(orch.latestProposal('francisco')).toMatchObject({ id: b.id, status: 'rejected' });
  });

  it('el reinicio borra las propuestas', () => {
    getOrchestrator().createProposal(draft('c'));
    resetOrchestrator();
    expect(getOrchestrator().latestProposal('francisco')).toBeUndefined();
  });

  it('sin BeloMock.approve no se da nada por aprobado', async () => {
    resetOrchestrator();
    expect(await getOrchestrator().approveOperation('ref-x', '123456')).toEqual({ ok: false, reason: 'not_found' });
  });
});
