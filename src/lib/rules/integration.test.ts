// H-71 integración: lo que Francisco cambia en /reglas llega al orquestador (topes) y Reiniciar lo borra.
import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { getOrchestrator, franciscoRules, resetOrchestrator } from '@/lib/orchestrator';
import { updateRules } from './store';

const draft: ProposalDraft = {
  userId: FRANCISCO_ID,
  ruleType: 'idle_balance',
  action: 'convert',
  amount: { amount: '2500000.00', currency: 'COLt' },
  to: { currency: 'USDT' },
  inputs: {},
  calculation: '',
  balanceAfter: { amount: '0.00', currency: 'COLt' },
  idemKey: 'h71-test',
};

beforeEach(() => resetOrchestrator());

describe('H-71 con el orquestador', () => {
  it('franciscoRules devuelve las reglas editadas', () => {
    updateRules(FRANCISCO_ID, { cushion: '500.000' });
    expect(franciscoRules(FRANCISCO_ID).find((r) => r.type === 'idle_balance')!.params.cushion).toBe('500000');
  });

  it('bajar el tope diario recorta la siguiente propuesta', () => {
    updateRules(FRANCISCO_ID, { dailyCap: '1.000.000' });
    expect(getOrchestrator().createProposal(draft)!.amount.amount).toBe('1000000.00');
  });

  it('Reiniciar vuelve los topes al seed', () => {
    updateRules(FRANCISCO_ID, { dailyCap: '1.000.000' });
    resetOrchestrator();
    expect(franciscoRules(FRANCISCO_ID).find((r) => r.type === 'daily_cap')!.params.amount).toBe('8000000');
    expect(getOrchestrator().createProposal({ ...draft, idemKey: 'h71-b' })!.amount.amount).toBe('2500000.00');
  });
});
