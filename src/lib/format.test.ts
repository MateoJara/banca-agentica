// formatMoney: el formato que ven Francisco en el chat y en las pantallas.
import { describe, expect, it } from 'vitest';
import { formatMoney } from './format';

describe('formatMoney', () => {
  it('pesos sin decimales y con punto de miles', () => {
    expect(formatMoney({ amount: '1450000.00', currency: 'COLt' })).toBe('$1.450.000');
    expect(formatMoney({ amount: '999', currency: 'COLt' })).toBe('$999');
    expect(formatMoney({ amount: '0.00', currency: 'COLt' })).toBe('$0');
  });
  it('los centavos de pesos no se redondean hacia arriba', () => {
    expect(formatMoney({ amount: '1450000.99', currency: 'COLt' })).toBe('$1.450.000');
  });
  it('dólares con dos decimales y coma', () => {
    expect(formatMoney({ amount: '120.5', currency: 'USDT' })).toBe('120,50 USDT');
    expect(formatMoney({ amount: '1800', currency: 'USDT' })).toBe('1.800,00 USDT');
    expect(formatMoney({ amount: '0.019', currency: 'USDT' })).toBe('0,01 USDT');
  });
  it('negativos, signo + y ceros a la izquierda', () => {
    expect(formatMoney({ amount: '-50000', currency: 'COLt' })).toBe('-$50.000');
    expect(formatMoney({ amount: '+50000', currency: 'COLt' })).toBe('$50.000');
    expect(formatMoney({ amount: '000450000', currency: 'COLt' })).toBe('$450.000');
    expect(formatMoney({ amount: ' 1000 ', currency: 'COLt' })).toBe('$1.000');
  });
});
