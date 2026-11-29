// Qué puede cambiar Francisco de sus reglas y cómo se valida (H-71, más los campos de D19).
import { describe, expect, it } from 'vitest';
import { crossCheck, EDITABLE, EDITABLE_FIELDS, RulesEditSchema } from './edit';

describe('RulesEditSchema', () => {
  it('limpia la plata escrita como en Colombia y los porcentajes con coma', () => {
    expect(RulesEditSchema.parse({ cushion: '$ 300.000', savePercent: '12,5', taxPercent: '15%' })).toEqual({
      cushion: '300000',
      savePercent: '12.5',
      taxPercent: '15',
    });
  });
  it('rechaza centavos en la plata, porcentajes de más de 100 y textos', () => {
    for (const bad of [{ cushion: '300000,50' }, { cushion: 'mucho' }, { savePercent: '101' }, { savePercent: '1.234' }]) {
      expect(RulesEditSchema.safeParse(bad).success).toBe(false);
    }
  });
  it('un campo que no existe se rechaza (strict)', () => {
    expect(RulesEditSchema.safeParse({ cushion: '1', active: 'true' }).success).toBe(false);
  });
  it('horas entre 1 y 72 y hora del lote como HH:MM', () => {
    expect(RulesEditSchema.safeParse({ idleHours: '72', roundBatchAt: '23:59' }).success).toBe(true);
    for (const bad of [{ idleHours: '0' }, { idleHours: '73' }, { idleHours: '1.5' }, { roundBatchAt: '24:00' }, { roundBatchAt: '8:00' }]) {
      expect(RulesEditSchema.safeParse(bad).success).toBe(false);
    }
  });
  it('cada campo editable apunta a una regla y un parámetro, y el esquema lo conoce', () => {
    for (const f of EDITABLE_FIELDS) {
      expect(EDITABLE[f].rule).toBeTruthy();
      expect(EDITABLE[f].param).toBeTruthy();
      expect(f in RulesEditSchema.shape).toBe(true);
    }
  });
});

describe('crossCheck', () => {
  it('sin choques no hay errores', () => {
    expect(crossCheck({ taxPercent: '15', savePercent: '20', dailyCap: '8000000', monthlyCap: '15000000' })).toEqual([]);
  });
  it('impuestos más ahorro debe ser menos de 100%', () => {
    expect(crossCheck({ taxPercent: '50', savePercent: '50' })).toEqual(['Impuestos más ahorro tiene que ser menos de 100%.']);
  });
  it('topes en cero y tope al día mayor que al mes', () => {
    expect(crossCheck({ dailyCap: '0', monthlyCap: '0' })).toEqual([
      'El tope al día tiene que ser mayor que cero.',
      'El tope al mes tiene que ser mayor que cero.',
    ]);
    expect(crossCheck({ dailyCap: '2', monthlyCap: '1' })).toContain('El tope al día no puede ser mayor que el tope al mes.');
  });
  it('saldo ocioso en 0%, redondeo fuera de 1.000 a 100.000 y cambio del dólar en 0%', () => {
    expect(crossCheck({ idlePercent: '0' })).toHaveLength(1);
    expect(crossCheck({ roundMultiple: '999' })).toHaveLength(1);
    expect(crossCheck({ roundMultiple: '100001' })).toHaveLength(1);
    expect(crossCheck({ roundMultiple: '1000' })).toEqual([]);
    expect(crossCheck({ convertPercent: '0' })).toHaveLength(1);
  });
});
