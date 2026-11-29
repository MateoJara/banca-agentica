// D15 Reparto del pago en dólares: impuestos y ahorro se quedan en USDT, el resto pasa a pesos.
import { describe, expect, it } from 'vitest';
import type { Rule, WatchEvent } from '@/contratos';
import { explainProposal, explainResult, explainWhy } from '@/lib/agent/explainer';
import { applyCaps, copValue } from './caps';
import { evaluateIncomeSplit, incomeSplitIdemKey } from './income-split';

const rule: Rule = {
  id: 'r1',
  userId: 'francisco',
  type: 'income_split',
  params: { taxPercent: '15', savePercent: '20', taxEnvelopeId: 'env-impuestos', saveEnvelopeId: 'env-ahorro' },
  active: true,
};
const pago = (amount = '1800.00', currency: 'USDT' | 'COLt' = 'USDT'): Extract<WatchEvent, { kind: 'income_detected' }> => ({
  kind: 'income_detected',
  txId: 'tx-pago',
  amount: { amount, currency },
  at: '2026-11-28T10:00:00-05:00',
});
const base = {
  userId: 'francisco',
  rule,
  event: pago(),
  usdtBalance: { amount: '1920.50', currency: 'USDT' as const },
  copPerUsdt: '4200.00',
  existingIdemKeys: new Set<string>(),
};

describe('evaluateIncomeSplit', () => {
  it('reparte USD 1.800: 270 impuestos, 360 ahorro y 1.170 a pesos a $4.200', () => {
    const d = evaluateIncomeSplit(base)!;
    expect(d.action).toBe('convert');
    expect(d.amount).toEqual({ amount: '1170.00', currency: 'USDT' });
    expect(d.to).toEqual({ currency: 'COLt' });
    expect(d.envelopes).toEqual([
      { envelopeId: 'env-impuestos', amount: { amount: '270.00', currency: 'USDT' } },
      { envelopeId: 'env-ahorro', amount: { amount: '360.00', currency: 'USDT' } },
    ]);
    expect(d.inputs.copEquivalent).toBe('4914000.00');
    expect(d.balanceAfter).toEqual({ amount: '750.50', currency: 'USDT' });
    expect(d.idemKey).toBe(incomeSplitIdemKey('francisco', 'tx-pago'));
  });

  it('nunca aparta centavos de más: USD 1.000,99', () => {
    const d = evaluateIncomeSplit({ ...base, event: pago('1000.99') })!;
    // 15% = 150,1485 → 150,14 · 20% = 200,198 → 200,19 · el resto suma exacto
    expect(d.envelopes!.map((e) => e.amount.amount)).toEqual(['150.14', '200.19']);
    expect(d.amount.amount).toBe('650.66');
  });

  it('no propone con pagos en pesos, reglas apagadas, pagos repetidos ni si la plata ya no está', () => {
    expect(evaluateIncomeSplit({ ...base, event: pago('1800.00', 'COLt') })).toBeNull();
    expect(evaluateIncomeSplit({ ...base, rule: { ...rule, active: false } })).toBeNull();
    expect(evaluateIncomeSplit({ ...base, existingIdemKeys: new Set([incomeSplitIdemKey('francisco', 'tx-pago')]) })).toBeNull();
    expect(evaluateIncomeSplit({ ...base, usdtBalance: { amount: '100.00', currency: 'USDT' } })).toBeNull();
  });

  it('rechaza porcentajes que suman 100% o más', () => {
    const malo = { ...rule, params: { ...rule.params, taxPercent: '60', savePercent: '40' } };
    expect(() => evaluateIncomeSplit({ ...base, rule: malo })).toThrow();
  });
});

describe('reparto y topes (se cuentan en pesos)', () => {
  const d = evaluateIncomeSplit(base)!;
  const limits = { daily: '8000000', monthly: '15000000' };

  it('cuenta por su equivalente en pesos', () => {
    expect(copValue(d)?.toFixed(2)).toBe('4914000.00');
  });

  it('si cabe se propone entero; si no cabe no se recorta, no se propone', () => {
    expect(applyCaps(d, limits, { today: '0.00', month: '0.00' })).toBe(d);
    expect(applyCaps(d, limits, { today: '4000000.00', month: '4000000.00' })).toBeNull();
  });

  it('sin equivalente en pesos no pasa nunca', () => {
    const inputs = { ...d.inputs };
    delete inputs.copEquivalent;
    expect(applyCaps({ ...d, inputs }, limits, { today: '0.00', month: '0.00' })).toBeNull();
  });
});

describe('mensajes del reparto', () => {
  const d = evaluateIncomeSplit(base)!;

  it('la propuesta cabe en el teléfono y pide la respuesta en palabras', () => {
    const { short } = explainProposal(d);
    expect(short.split('\n').length).toBeLessThanOrEqual(6);
    expect(short).toContain('¡Te llegó tu pago de USD 1.800!');
    expect(short).toContain('*sí, adelante*');
  });

  it('el porqué dice la regla, la cuenta y que impuestos y ahorro no se cambian', () => {
    const why = explainWhy(d);
    expect(why).toContain('Tú fijaste 15% para impuestos y 20% para ahorro');
    expect(why).toContain('= USD 1.170 × $4.200 = $4.914.000');
    expect(why).toContain('queda en dólares');
  });

  it('el resultado cuenta lo que se cambió y lo que se apartó', () => {
    expect(explainResult({ status: 'success' }, d)).toBe(
      'Hecho: cambié USD 1.170 y te llegaron $4.914.000 en pesos. Aparté USD 270 para impuestos y USD 360 para tu ahorro, en dólares. Quedó en tu historial y cuenta en tu resumen.',
    );
  });
});
