// D15 Alerta de tasa y reparto que cambia solo lo del mes.
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { explainProposal, explainWhy } from '@/lib/agent/explainer';
import { evaluateFxAlert, fxAlertIdemKey } from './fx-alert';
import { evaluateIncomeSplit } from './income-split';

const rule: Rule = {
  id: 'r-fx',
  userId: 'francisco',
  type: 'fx_alert',
  params: { minAboveAvgPercent: '3', convertPercent: '50', minFreeUsdt: '50' },
  active: true,
};
const now = '2026-11-28T15:00:00-05:00';
const base = {
  userId: 'francisco',
  rule,
  event: { kind: 'fx_rate' as const, copPerUsdt: '4200.00', avg30d: '3950.00', at: now },
  usdtBalance: { amount: '1170.50', currency: 'USDT' as const },
  reservedUsdt: '730.00', // impuestos 270 + ahorro 460
  now,
  existingIdemKeys: new Set<string>(),
};

describe('evaluateFxAlert', () => {
  it('con el dólar 6,3% sobre el promedio propone cambiar la mitad de lo libre', () => {
    const d = evaluateFxAlert(base)!;
    expect(d.amount).toEqual({ amount: '220.25', currency: 'USDT' }); // (1.170,50 - 730) / 2
    expect(d.to).toEqual({ currency: 'COLt' });
    expect(d.inputs).toMatchObject({ abovePercent: '6,3', free: '440.50', copEquivalent: '925050.00', extraVsAvg: '55062.00' });
    expect(d.idemKey).toBe(fxAlertIdemKey('francisco', now));
  });

  it('no molesta si el dólar no pasa el umbral, si ya avisó hoy o si casi no hay dólares libres', () => {
    expect(evaluateFxAlert({ ...base, event: { ...base.event, copPerUsdt: '4050.00' } })).toBeNull(); // 2,5%
    expect(evaluateFxAlert({ ...base, existingIdemKeys: new Set([fxAlertIdemKey('francisco', now)]) })).toBeNull();
    expect(evaluateFxAlert({ ...base, reservedUsdt: '1130.00' })).toBeNull(); // 40,50 libres < 50
    expect(evaluateFxAlert({ ...base, rule: { ...rule, active: false } })).toBeNull();
  });

  it('nunca toca los sobres: si lo apartado es más que el saldo, no hay nada libre', () => {
    expect(evaluateFxAlert({ ...base, reservedUsdt: '2000.00' })).toBeNull();
  });

  it('el mensaje es honesto: compara con el promedio y no promete que siga subiendo', () => {
    const d = evaluateFxAlert(base)!;
    const { short } = explainProposal(d);
    expect(short.split('\n').length).toBeLessThanOrEqual(6);
    expect(short).toContain('No sé si va a seguir subiendo');
    expect(explainWhy(d)).toContain('no una predicción');
  });
});

describe('reparto con lo del mes (monthlyPesos)', () => {
  const split: Rule = {
    id: 'r-split',
    userId: 'francisco',
    type: 'income_split',
    params: { taxPercent: '15', savePercent: '20', taxEnvelopeId: 'env-impuestos', saveEnvelopeId: 'env-ahorro', monthlyPesos: '3000000' },
    active: true,
  };
  const input = {
    userId: 'francisco',
    rule: split,
    event: { kind: 'income_detected' as const, txId: 'tx-1', amount: { amount: '1800.00', currency: 'USDT' as const }, at: now },
    usdtBalance: { amount: '1920.50', currency: 'USDT' as const },
    existingIdemKeys: new Set<string>(),
  };

  it('a $4.000 cambia USD 750 para los $3.000.000 del mes y deja USD 420 libres', () => {
    const d = evaluateIncomeSplit({ ...input, copPerUsdt: '4000.00' })!;
    expect(d.amount.amount).toBe('750.00');
    expect(d.inputs).toMatchObject({ free: '420.00', copEquivalent: '3000000.00' });
  });

  it('redondea hacia arriba al centavo para que lleguen completos los pesos', () => {
    const d = evaluateIncomeSplit({ ...input, copPerUsdt: '4100.00' })!;
    expect(d.amount.amount).toBe('731.71'); // 3.000.000 / 4.100 = 731,707…
    expect(Number(d.inputs.copEquivalent)).toBeGreaterThanOrEqual(3000000);
  });

  it('si el pago no alcanza para el mes, cambia todo lo que no es impuestos ni ahorro', () => {
    const d = evaluateIncomeSplit({ ...input, copPerUsdt: '1000.00' })!;
    expect(d.amount.amount).toBe('1170.00');
    expect(d.inputs.free).toBe('0.00');
  });
});
