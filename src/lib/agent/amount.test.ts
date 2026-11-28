import { describe, expect, it } from 'vitest';
import { parseAmountCop } from './amount';

describe('parseAmountCop', () => {
  it.each([
    ['¿me alcanza para unos tenis de 280 mil?', '280000.00'],
    ['280.000', '280000.00'],
    ['$280000', '280000.00'],
    ['280,000', '280000.00'],
    ['280k', '280000.00'],
    ['1.300.000', '1300000.00'],
    ['1,3 millones', '1300000.00'],
    ['1.5 millones', '1500000.00'],
    ['un millón', '1000000.00'],
    ['medio millón', '500000.00'],
    ['2 palos', '2000000.00'],
    ['me alcanza para 50 mil de mercado', '50000.00'],
    ['12,5 mil', '12500.00'],
    ['¿puedo gastar 1300000?', '1300000.00'],
  ])('"%s" → %s', (text, expected) => {
    expect(parseAmountCop(text)).toBe(expected);
  });

  it.each(['¿me alcanza?', 'para unos tenis', '0 pesos', ''])('"%s" no tiene monto', (text) => {
    expect(parseAmountCop(text)).toBeNull();
  });
});
