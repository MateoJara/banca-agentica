// Ayudas de dinero del motor: todo monto entra y sale como string decimal; nunca number.
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { floorToPesos, formatCop, formatPercent, isDecimalText, isMoneyText, toAmountText, toDecimal } from './money';

describe('isDecimalText e isMoneyText', () => {
  it('aceptan enteros y decimales sin separadores de miles', () => {
    for (const v of ['0', '1200000', '1200000.5', '1200000.50']) {
      expect(isDecimalText(v)).toBe(true);
      expect(isMoneyText(v)).toBe(true);
    }
  });
  it('rechazan puntos de miles, comas, signos, espacios y vacío', () => {
    for (const v of ['300.000.00', '1,5', '-5', '+5', ' 5', '5 ', '', '.5', '5.', 'abc', 'NaN', 'Infinity']) {
      expect(isDecimalText(v)).toBe(false);
      expect(isMoneyText(v)).toBe(false);
    }
  });
  it('"300.000" se lee como decimal pero no como plata (evita confundir 300 mil con 300 pesos)', () => {
    expect(isDecimalText('300.000')).toBe(true);
    expect(isMoneyText('300.000')).toBe(false);
  });
  it('la plata admite máximo 2 decimales', () => {
    expect(isMoneyText('10.123')).toBe(false);
    expect(isDecimalText('10.123')).toBe(true);
  });
});

describe('toDecimal', () => {
  it('convierte texto válido sin perder precisión', () => {
    expect(toDecimal('0.1').plus(toDecimal('0.2')).toFixed()).toBe('0.3');
    expect(toDecimal('999999999999.99').toFixed(2)).toBe('999999999999.99');
  });
  it('lanza con texto inválido', () => {
    expect(() => toDecimal('1,5')).toThrow('Monto inválido');
    expect(() => toDecimal('')).toThrow();
  });
});

describe('toAmountText y floorToPesos', () => {
  it('siempre dos decimales, cortando hacia abajo (nunca redondea a favor)', () => {
    expect(toAmountText(new Decimal('450000'))).toBe('450000.00');
    expect(toAmountText(new Decimal('10.999'))).toBe('10.99');
    expect(toAmountText(new Decimal('0'))).toBe('0.00');
  });
  it('floorToPesos quita los centavos hacia abajo', () => {
    expect(floorToPesos(new Decimal('450000.99')).toFixed()).toBe('450000');
    expect(floorToPesos(new Decimal('0.5')).toFixed()).toBe('0');
  });
});

describe('formatCop y formatPercent', () => {
  it('formato colombiano: punto de miles y coma decimal', () => {
    expect(formatCop(new Decimal('1200000'))).toBe('1.200.000');
    expect(formatCop(new Decimal('1200000.5'))).toBe('1.200.000,5');
    expect(formatCop(new Decimal('999'))).toBe('999');
    expect(formatCop(new Decimal('0'))).toBe('0');
  });
  it('porcentajes con coma', () => {
    expect(formatPercent(new Decimal('50'))).toBe('50%');
    expect(formatPercent(new Decimal('12.5'))).toBe('12,5%');
  });
});
