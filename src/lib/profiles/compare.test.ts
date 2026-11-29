// H-72: el comparador usa el motor real. "Equilibrada" tiene que dar exactamente las cifras del guion v2
// (las mismas que comprueba src/e2e/guion.test.ts) y los otros perfiles, resultados distintos.
import { describe, expect, it } from 'vitest';
import { franciscoSeed } from '@/lib/db/seed-data';
import { compareProfiles, runProfile } from './compare';
import { PROFILES, profileRules, type Profile } from './profiles';

const byId = (id: string) => compareProfiles().find((r) => r.profile.id === id)!;

describe('H-72 Equilibrada = el Francisco del guion', () => {
  const r = byId('equilibrada');

  it('usa las reglas del seed sin cambios', () => {
    expect(r.rules.map(({ id: _id, ...x }) => x)).toEqual(franciscoSeed().rules);
  });

  it('reparto: USD 270 impuestos, 360 ahorro, 750 a pesos ($3.000.000), 420 libres', () => {
    expect(r.split.status).toBe('propuesta');
    if (r.split.status !== 'propuesta') return;
    expect(r.split.draft.inputs).toMatchObject({ tax: '270.00', save: '360.00', free: '420.00' });
    expect(r.split.draft.amount).toEqual({ amount: '750.00', currency: 'USDT' });
    expect(r.split.pesos).toBe('3000000.00');
  });

  it('alerta del dólar: USD 220,25 × $4.200 = $925.050, sobre USD 440,50 libres', () => {
    expect(r.fx.status).toBe('propuesta');
    if (r.fx.status !== 'propuesta') return;
    expect(r.fx.draft.amount.amount).toBe('220.25');
    expect(r.fx.draft.inputs).toMatchObject({ free: '440.50', abovePercent: '6,3' });
    expect(r.fx.pesos).toBe('925050.00');
  });

  it('saldos finales iguales a los del guion: $5.375.050 y 950,25 USDT', () => {
    expect(r.end).toEqual({ colt: '5375050.00', usdt: '950.25', reservedUsdt: '730.00' });
  });
});

describe('H-72 los otros perfiles dan resultados distintos', () => {
  it('Cuidadosa: el tope frena el reparto y el dólar no llega a su 8%', () => {
    const r = byId('cuidadosa');
    expect(r.split.status).toBe('frenada');
    if (r.split.status === 'frenada') expect(r.split.reason).toContain('$2.000.000 y el tope al día deja $1.500.000');
    expect(r.fx.status).toBe('sin_propuesta');
    if (r.fx.status === 'sin_propuesta') expect(r.fx.reason).toContain('espera 8%');
    expect(r.end.colt).toBe('1450000.00'); // no se movió nada
  });

  it('Ahorradora: aparta más en dólares y cambia menos con la alerta', () => {
    const r = byId('ahorradora');
    expect(r.split.status).toBe('propuesta');
    expect(r.fx.status).toBe('propuesta');
    if (r.split.status !== 'propuesta' || r.fx.status !== 'propuesta') return;
    expect(r.split.draft.inputs.save).toBe('720.00'); // 40% de 1.800
    expect(Number(r.fx.draft.amount.amount)).toBeLessThan(220.25);
  });

  it('los tres terminan con saldos distintos', () => {
    const ends = compareProfiles().map((r) => `${r.end.colt}|${r.end.usdt}`);
    expect(new Set(ends).size).toBe(3);
  });
});

describe('H-72 solo cambia parámetros existentes', () => {
  it('si lo frena el tope del mes, el motivo lo dice', () => {
    const monthly: Profile = { id: 'cuidadosa', name: 'Mes corto', idea: '', changes: { monthly_cap: { amount: '1000000' } } };
    const r = runProfile(monthly);
    expect(r.split.status).toBe('frenada');
    if (r.split.status === 'frenada') expect(r.split.reason).toContain('el tope al mes deja $1.000.000');
  });

  it('un perfil con un parámetro inventado falla', () => {
    const bad: Profile = { id: 'cuidadosa', name: 'Mala', idea: '', changes: { fx_alert: { inventado: '1' } } };
    expect(() => profileRules(bad)).toThrow('no existe');
  });

  it('todos los perfiles definidos son válidos', () => {
    for (const p of PROFILES) expect(() => runProfile(p)).not.toThrow();
  });
});
