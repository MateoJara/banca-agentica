// Textos de las alertas de factura (H-41) y cuáles piden revisar antes de pagar.
import { describe, expect, it } from 'vitest';
import { describeAlert, isWarning, money } from './alerts';
import type { InvoiceAlert } from './types';

const alerts: InvoiceAlert[] = [
  { kind: 'amount_jump', previous: { amount: '89900.00', currency: 'COLt' }, current: { amount: '121365.00', currency: 'COLt' }, percent: '35.00' },
  { kind: 'belotag_changed', expected: '@conexion-hogar', received: '@conexion-h0gar' },
  { kind: 'missing_belotag' },
  { kind: 'multiple_belotags', found: ['@uno', '@dos'] },
  { kind: 'new_issuer' },
];

describe('describeAlert', () => {
  it('cada alerta usa solo los datos que trae', () => {
    expect(describeAlert(alerts[0])).toBe('Subió 35,00%: la vez pasada pagaste $89.900 y ahora piden $121.365.');
    expect(describeAlert(alerts[1])).toContain('@conexion-h0gar');
    expect(describeAlert(alerts[1])).toContain('@conexion-hogar');
    expect(describeAlert(alerts[2])).toBe('No dice a qué belotag pagar.');
    expect(describeAlert(alerts[3])).toContain('@uno, @dos');
    expect(describeAlert(alerts[4])).toContain('primera factura');
  });
});

describe('isWarning', () => {
  it('todas piden revisar menos el emisor nuevo, que es informativa', () => {
    expect(alerts.map(isWarning)).toEqual([true, true, true, true, false]);
  });
});

describe('money', () => {
  it('pesos sin centavos y dólares con dos decimales', () => {
    expect(money({ amount: '89900.99', currency: 'COLt' })).toBe('$89.900');
    expect(money({ amount: '12.5', currency: 'USDT' })).toBe('12,50 USDT');
  });
});
