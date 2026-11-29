// Vista previa del próximo pago y aviso de topes en /reglas.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import { compareProfiles } from '@/lib/profiles/compare';
import { previewSplit, shownPesos, type PreviewInput } from './preview';
import { currentValues, resetRules } from './store';

resetRules();
const saved = currentValues(FRANCISCO_ID); // reglas del seed
const base: PreviewInput = { form: {}, saved, income: '1800.00', rate: '4000.00', now: '2026-11-28T09:00:00-05:00' };

describe('previewSplit con las reglas de Francisco', () => {
  it('sin cambios: es el reparto del guion (USD 270 / 360 / 750 → $3.000.000, 420 libres)', () => {
    expect(previewSplit(base)).toEqual({
      kind: 'ok',
      tax: '270.00',
      save: '360.00',
      toPesos: '750.00',
      pesos: '3000000.00',
      pesosShown: '3000000.00',
      approx: false,
      free: '420.00',
    });
  });

  it('lee lo que escribe como en el formulario (puntos de miles, coma decimal)', () => {
    const r = previewSplit({ ...base, form: { savePercent: '22,5', monthlyPesos: '2.000.000' } });
    expect(r).toMatchObject({ kind: 'ok', save: '405.00', toPesos: '500.00', pesos: '2000000.00', free: '625.00' });
  });

  it('un campo vacío usa lo guardado', () => {
    expect(previewSplit({ ...base, form: { taxPercent: '', savePercent: '  ' } })).toMatchObject({ kind: 'ok', tax: '270.00' });
  });
});

describe('aviso de topes', () => {
  it('un tope al día menor que los pesos del mes frena el reparto', () => {
    expect(previewSplit({ ...base, form: { dailyCap: '2.000.000' } })).toMatchObject({
      kind: 'blocked',
      pesos: '3000000.00',
      cap: { binding: 'daily', limit: '2000000.00' },
    });
  });

  it('justo en el tope sí cabe', () => {
    expect(previewSplit({ ...base, form: { dailyCap: '3.000.000' } }).kind).toBe('ok');
  });

  it('el tope que frena puede ser el del mes', () => {
    expect(previewSplit({ ...base, form: { dailyCap: '1.000.000', monthlyCap: '1.000.000' } })).toMatchObject({
      kind: 'blocked',
      cap: { limit: '1000000.00' },
    });
  });

  it('coincide con /perfiles: Cuidadoso queda frenada y las otras dos no', () => {
    for (const r of compareProfiles()) {
      const p = r.rules.find((x) => x.type === 'income_split')!.params;
      const cap = (t: string) => r.rules.find((x) => x.type === t)!.params.amount;
      const preview = previewSplit({
        ...base,
        form: { taxPercent: p.taxPercent, savePercent: p.savePercent, monthlyPesos: p.monthlyPesos, dailyCap: cap('daily_cap'), monthlyCap: cap('monthly_cap') },
      });
      expect(preview.kind, r.profile.name).toBe(r.split.status === 'frenada' ? 'blocked' : 'ok');
    }
  });
});

describe('datos inválidos', () => {
  it.each([
    [{ taxPercent: '50', savePercent: '50' }, 'menos de 100%'],
    [{ taxPercent: 'mucho' }, 'porcentaje'],
    [{ dailyCap: '20.000.000' }, 'no puede ser mayor que el tope al mes'],
    [{ monthlyPesos: '3.000.000,50' }, 'pesos enteros'],
  ])('%o', (form, message) => {
    const r = previewSplit({ ...base, form });
    expect(r.kind).toBe('invalid');
    if (r.kind === 'invalid') expect(r.errors.join(' ')).toContain(message);
  });
});

describe('propiedades', () => {
  it('nunca aparta ni cambia más de lo que llega, y cuadra al centavo', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 49 }), fc.integer({ min: 0, max: 49 }), fc.integer({ min: 0, max: 20_000_000 }), (tax, save, pesos) => {
        const r = previewSplit({ ...base, form: { taxPercent: String(tax), savePercent: String(save), monthlyPesos: String(pesos) } });
        if (r.kind !== 'ok' && r.kind !== 'blocked') return;
        const sum = [r.tax, r.save, r.toPesos, r.free].reduce((s, v) => s + Math.round(Number(v) * 100), 0);
        expect(sum).toBe(180000); // USD 1.800,00 en centavos
        expect(Number(r.toPesos)).toBeGreaterThan(0);
      }),
    );
  });
});

describe('pesos del próximo pago en pantalla (redondeo de income-split)', () => {
  it('a $4.200 llegan $3.000.018: se muestra "unos $3.000.000"', () => {
    expect(shownPesos('3000018.00', '3000000', '4200.00')).toEqual({ pesosShown: '3000000.00', approx: true });
  });
  it('a $4.000 es exacto y sin pesos del mes se muestra tal cual', () => {
    expect(shownPesos('3000000.00', '3000000', '4000.00')).toEqual({ pesosShown: '3000000.00', approx: false });
    expect(shownPesos('2500000.00', undefined, '4000.00')).toEqual({ pesosShown: '2500000.00', approx: false });
  });
  it('la vista previa a $4.200 trae unos $3.000.000', () => {
    const p = previewSplit({ ...base, rate: '4200.00' });
    expect(p).toMatchObject({ kind: 'ok', pesos: '3000018.00', pesosShown: '3000000.00', approx: true });
  });
});
