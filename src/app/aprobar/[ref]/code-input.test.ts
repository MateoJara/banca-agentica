// Casillas del código de 6 dígitos y cuenta regresiva de /aprobar.
import { describe, expect, it } from 'vitest';
import { formatCountdown, pasteDigits, typeAt, typeDigit } from './code-input';

describe('typeDigit', () => {
  it('deja solo el último dígito escrito', () => {
    expect(typeDigit('7')).toBe('7');
    expect(typeDigit('37')).toBe('7');
    expect(typeDigit('a')).toBe('');
    expect(typeDigit('')).toBe('');
    expect(typeDigit('٣')).toBe(''); // dígitos de otros alfabetos no cuentan
  });
});

describe('pasteDigits', () => {
  it('reparte el código pegado del correo en las 6 casillas, con espacios o guiones', () => {
    expect(pasteDigits('123456')).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(pasteDigits(' 12 34-56 ')).toEqual(['1', '2', '3', '4', '5', '6']);
  });
  it('si pegan de más, toma los primeros 6; si pegan de menos, el resto queda vacío', () => {
    expect(pasteDigits('12345678')).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(pasteDigits('12')).toEqual(['1', '2', '', '', '', '']);
  });
  it('sin dígitos no cambia nada', () => {
    expect(pasteDigits('hola')).toBeNull();
    expect(pasteDigits('')).toBeNull();
  });
});

describe('formatCountdown', () => {
  it('minutos y segundos con dos cifras', () => {
    expect(formatCountdown(905)).toBe('15:05');
    expect(formatCountdown(60)).toBe('1:00');
    expect(formatCountdown(9)).toBe('0:09');
  });
  it('en cero o menos dice vencido', () => {
    expect(formatCountdown(0)).toBe('vencido');
    expect(formatCountdown(-5)).toBe('vencido');
  });
});

describe('typeAt', () => {
  const empty = ['', '', '', '', '', ''];
  it('un dígito llena la casilla y pasa a la siguiente', () => {
    expect(typeAt(empty, 0, '4')).toEqual({ digits: ['4', '', '', '', '', ''], focus: 1 });
    expect(typeAt(empty, 5, '9')).toEqual({ digits: ['', '', '', '', '', '9'], focus: null });
  });
  it('borrar deja la casilla vacía y el foco quieto', () => {
    expect(typeAt(['1', '2', '', '', '', ''], 1, '')).toEqual({ digits: ['1', '', '', '', '', ''], focus: null });
  });
  it('varios dígitos juntos (autocompletar del celular) se reparten desde esa casilla', () => {
    expect(typeAt(empty, 0, '493615')).toEqual({ digits: ['4', '9', '3', '6', '1', '5'], focus: 5 });
    expect(typeAt(['1', '', '', '', '', ''], 1, '23')).toEqual({ digits: ['1', '2', '3', '', '', ''], focus: 3 });
  });
  it('lo que sobra no se sale de las 6 casillas', () => {
    expect(typeAt(empty, 4, '98765')).toEqual({ digits: ['', '', '', '', '9', '8'], focus: 5 });
  });
  it('las letras no cuentan', () => {
    expect(typeAt(empty, 0, 'a')).toEqual({ digits: empty, focus: null });
  });
});
