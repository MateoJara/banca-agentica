import { describe, expect, it } from 'vitest';
import type { Proposal, Rule } from '@/contratos';
import { evaluateIdleBalance } from '@/lib/engine/idle-balance';
import { absoluteUrl, explainAnswer, explainProposal, explainResult, explainWhy } from './explainer';

// Escenario del documento maestro (H-10): saldo 1.200.000, colchón 300.000, 4 h quieto → 450.000
const rule: Rule = {
  id: 'r1',
  userId: 'francisco',
  type: 'idle_balance',
  params: { cushion: '300000', idleHours: '4', percent: '50' },
  active: true,
};
const draft = evaluateIdleBalance({
  userId: 'francisco',
  event: { kind: 'idle_balance', available: { amount: '1200000.00', currency: 'COLt' }, idleSince: '2026-11-28T10:00:00-05:00' },
  rule,
  now: '2026-11-28T14:00:00-05:00',
  existingIdemKeys: new Set(),
})!;
const proposal: Proposal = { ...draft, id: 'prop-1', status: 'proposed', expiresAt: '2026-11-28T19:15:00Z' };

describe('explainProposal (plantilla, sin IA)', () => {
  it('el motor sí produce la propuesta de ejemplo', () => {
    expect(draft.amount.amount).toBe('450000.00');
  });

  it('cita la regla, el monto, el saldo final y las tasas', () => {
    const { short } = explainProposal(draft, { COLt: '0.14', USDT: '0.10' });
    expect(short).toContain('4 h quieto');
    expect(short).toContain('$900.000 sobre tu colchón de $300.000');
    expect(short).toContain('pasar $450.000 a dólares digitales (USDT)');
    expect(short).toContain('regla: saldo ocioso');
    expect(short).toContain('Te quedarían $750.000 en pesos');
    expect(short).toContain('rinden 14% al año y USDT 10%');
    expect(short).toContain('*sí, adelante*');
  });

  it('cabe en 6 líneas de WhatsApp', () => {
    const { short } = explainProposal(draft, { COLt: '0.14', USDT: '0.10' });
    expect(short.split('\n').length).toBeLessThanOrEqual(6);
  });

  it('sin tasas no inventa la línea de rendimiento, pero sí explica el ahorro en dólares', () => {
    const { short } = explainProposal(draft);
    expect(short).not.toContain('rinden');
    expect(short).toContain('queda en dólares');
  });

  it('D12 (#17): la conversión a USDT se presenta como ahorro en dólares, con las dos tasas', () => {
    const { short, why } = explainProposal(draft, { COLt: '0.14', USDT: '0.10' });
    expect(short).toContain(
      'Así una parte de tu ahorro queda en dólares y no pierde valor si el peso baja. Tus pesos rinden 14% al año y USDT 10%.',
    );
    expect(why).toContain('Para qué: la regla lo pasa a USDT para que ese ahorro quede en dólares');
  });

  it('si no pasa a USDT, no habla de dólares', () => {
    const p = { ...draft, action: 'envelope_only' as const, to: { envelopeId: 'env-viaje' } };
    const { short, why } = explainProposal(p, { COLt: '0.14', USDT: '0.10' });
    expect(short).toContain('Hoy tus pesos rinden 14%');
    expect(short).not.toContain('dólares');
    expect(why).not.toContain('Para qué');
  });

  it('funciona con la propuesta guardada por el orquestador', () => {
    expect(explainProposal(proposal).short).toContain('$450.000');
  });

  it('una transferencia por belotag nombra el destino', () => {
    const p = { ...draft, ruleType: 'payday' as const, action: 'transfer_belotag' as const, to: { belotag: '@mama' }, inputs: {} };
    expect(explainProposal(p).short).toContain('enviar $450.000 a @mama (regla: quincena)');
  });
});

describe('explainWhy ("por qué")', () => {
  it('muestra la regla, los datos y la cuenta', () => {
    const why = explainWhy(draft);
    expect(why).toContain('Regla: saldo ocioso');
    expect(why).toContain('saldo $1.200.000');
    expect(why).toContain('colchón $300.000');
    expect(why).toContain('4 h sin movimiento');
    expect(why).toContain('apartar el 50%');
    expect(why).toContain('$1.200.000 - $300.000 = $900.000 × 50% = $450.000');
    expect(why).toContain('Nada se mueve sin tu aprobación');
  });

  it('en un envío no muestra campos internos ("kind: send")', () => {
    const send = {
      ...draft,
      ruleType: 'manual_transfer' as const,
      action: 'transfer_belotag' as const,
      amount: { amount: '20000.00', currency: 'COLt' as const },
      to: { belotag: '@mama-gomez' },
      inputs: { kind: 'send', contact: 'Mamá', belotag: '@mama-gomez', balance: '1450000.00' },
      calculation: '20.000 a Mamá (@mama-gomez)',
    };
    const why = explainWhy(send);
    expect(why).not.toMatch(/kind|contact:|send\b/);
    expect(why).toContain('contacto Mamá · belotag @mama-gomez · saldo $1.450.000');
  });
});

describe('explainAnswer (respuesta a 1/2/3)', () => {
  it('"1" manda el link de Belo y nunca pide el código', () => {
    const r = explainAnswer({
      kind: 'awaiting_approval',
      proposal,
      operation: { id: 'op-1', proposalId: 'prop-1', beloRef: 'b1', approvalUrl: 'http://localhost:3000/aprobar/b1', status: 'awaiting_approval', updatedAt: '' },
    });
    expect(r).toContain('http://localhost:3000/aprobar/b1');
    expect(r).toContain('nunca aquí');
  });

  it.each([
    ['no_pending', 'No tienes ninguna propuesta pendiente'],
    ['postponed', 'pendiente'],
    ['rejected', 'no muevo nada'],
    ['expired', 'venció'],
  ] as const)('%s tiene su texto', (kind, text) => {
    expect(explainAnswer(kind === 'no_pending' ? { kind } : { kind, proposal })).toContain(text);
  });

  it('bloqueada por tope (H-23, P2) dice cuánto queda y que no se movió nada', () => {
    const r = explainAnswer({ kind: 'blocked', proposal, room: '200000.00' });
    expect(r).toContain('topes');
    expect(r).toContain('$200.000');
    expect(r).toContain('No se movió nada');
  });

  it('error de Belo dice que no se movió nada', () => {
    expect(explainAnswer({ kind: 'belo_error', proposal, message: 'timeout' })).toContain('no se movió nada');
  });
});

describe('absoluteUrl (links que se abren desde WhatsApp)', () => {
  it('usa PUBLIC_BASE_URL si existe', () => {
    expect(absoluteUrl('/aprobar/b1', { PUBLIC_BASE_URL: 'https://demo.example/' })).toBe('https://demo.example/aprobar/b1');
  });
  it('si no, la URL de producción que pone Vercel', () => {
    expect(absoluteUrl('/aprobar/b1', { VERCEL_PROJECT_PRODUCTION_URL: 'banca-agentica-sandy.vercel.app' })).toBe(
      'https://banca-agentica-sandy.vercel.app/aprobar/b1',
    );
  });
  it('sin base queda relativo, y un link completo no se toca', () => {
    expect(absoluteUrl('/aprobar/b1', {})).toBe('/aprobar/b1');
    expect(absoluteUrl('https://belo.app/x', { PUBLIC_BASE_URL: 'https://otra' })).toBe('https://belo.app/x');
  });
});

describe('explainResult (cómo terminó)', () => {
  it('éxito dice qué se hizo y cuánto queda', () => {
    const r = explainResult({ status: 'success' }, draft);
    expect(r).toContain('Hecho');
    expect(r).toContain('Te quedan $750.000');
  });
  it('fallo aclara que la plata sigue igual', () => {
    expect(explainResult({ status: 'failed' }, draft)).toContain('Tu plata sigue igual');
  });
  it('vencida aclara que no se movió nada', () => {
    expect(explainResult({ status: 'expired' }, draft)).toContain('No se movió nada');
  });
});
