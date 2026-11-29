import { describe, expect, it } from 'vitest';
import { cleanForSpeech, numberToSpanish, pickVoice, toSentences } from './speech-text';
import { joinDictation } from './voice';

describe('joinDictation', () => {
  it('une lo escrito con lo dictado con un solo espacio', () => {
    expect(joinDictation('¿me alcanza para ', '280 mil')).toBe('¿me alcanza para 280 mil');
    expect(joinDictation('', ' saldo ')).toBe('saldo');
  });
  it('si no se dijo nada, deja lo que había', () => {
    expect(joinDictation('hola', '   ')).toBe('hola');
  });
});

describe('numberToSpanish', () => {
  // Con apócope: así se dicen antes de la palabra "pesos" (veintiún pesos, ciento un pesos)
  it.each([
    [0, 'cero'],
    [15, 'quince'],
    [21, 'veintiún'],
    [100, 'cien'],
    [101, 'ciento un'],
    [1000, 'mil'],
    [21000, 'veintiún mil'],
    [280000, 'doscientos ochenta mil'],
    [525000, 'quinientos veinticinco mil'],
    [1450000, 'un millón cuatrocientos cincuenta mil'],
    [3000000, 'tres millones'],
    [2070000, 'dos millones setenta mil'],
    [1000000000, 'mil millones'],
  ])('%i → %s', (n, words) => {
    expect(numberToSpanish(n, true)).toBe(words);
  });
  it('sin apócope, el uno final queda "uno"', () => {
    expect(numberToSpanish(31)).toBe('treinta y uno');
    expect(numberToSpanish(31, true)).toBe('treinta y un');
  });
});

describe('cleanForSpeech', () => {
  it('quita negritas, viñetas y links, y no lee la ruta de aprobación', () => {
    const out = cleanForSpeech('Tus reglas:\n• *Saldo ocioso*: 50%\nApruébalo en este link:\n/aprobar/op-123\nListo.');
    expect(out).not.toMatch(/[*•$]|aprobar\//);
    expect(out).toContain('Saldo ocioso: 50 por ciento');
  });
  it('lee los montos como se dicen', () => {
    expect(cleanForSpeech('Tienes $1.450.000 en tu cuenta')).toBe('Tienes un millón cuatrocientos cincuenta mil pesos en tu cuenta');
    expect(cleanForSpeech('Faltan $3.000.000')).toBe('Faltan tres millones de pesos');
    expect(cleanForSpeech('Te quedan $925.000')).toContain('novecientos veinticinco mil pesos');
    expect(cleanForSpeech('120,50 USDT')).toBe('ciento veinte con cincuenta dólares digitales');
  });
  it('no deja un punto después de los dos puntos', () => {
    expect(cleanForSpeech('Tu saldo disponible:\n• Pesos: $1.000')).toBe('Tu saldo disponible: Pesos: mil pesos');
  });
  it('lee porcentajes, horas, minutos y tasas', () => {
    expect(cleanForSpeech('14% E.A. tras 4 h; te quedan 5 min')).toBe('14 por ciento efectivo anual tras 4 horas; te quedan 5 minutos');
    expect(cleanForSpeech('a dólares digitales (USDT)')).toBe('a dólares digitales');
  });
});

describe('toSentences', () => {
  it('agrupa frases cortas y parte las largas', () => {
    expect(toSentences('Hola. Qué tal. Todo bien.', 180)).toEqual(['Hola. Qué tal. Todo bien.']);
    expect(toSentences('Una frase larga aquí. Otra frase larga aquí.', 25)).toEqual(['Una frase larga aquí.', 'Otra frase larga aquí.']);
  });
});

describe('pickVoice', () => {
  it('prefiere es-CO y Latinoamérica sobre España, y las de más calidad', () => {
    const v = [
      { name: 'Monica', lang: 'es-ES' },
      { name: 'Google español de Estados Unidos', lang: 'es-US' },
      { name: 'Paulina', lang: 'es-MX' },
      { name: 'Samantha', lang: 'en-US' },
    ];
    expect(pickVoice(v)?.name).toBe('Google español de Estados Unidos');
    expect(pickVoice([...v, { name: 'Natural', lang: 'es_CO' }])?.name).toBe('Natural');
  });
  it('sin voces en español devuelve undefined', () => {
    expect(pickVoice([{ name: 'Samantha', lang: 'en-US' }])).toBeUndefined();
    expect(pickVoice([])).toBeUndefined();
  });
});
