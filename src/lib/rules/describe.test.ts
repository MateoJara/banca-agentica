// H-70: cada número de "Tus reglas" sale de las reglas reales de main (seed de Francisco), no de copias.
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { franciscoSeed } from '@/lib/db/seed-data';
import { describeRules } from './describe';

const seed = franciscoSeed();
const rules: Rule[] = seed.rules.map((r, i) => ({ ...r, id: `r${i}` }));
const fx = { copPerUsdt: '4200', avg30d: '4050', at: '2026-11-28T09:00:00-05:00' };

describe('H-70 Tus reglas con los datos de Francisco', () => {
  const view = describeRules({ rules, bills: seed.bills, fx });

  it('lo que revisa: saldos, tasa de hoy contra el promedio y el colchón', () => {
    expect(view.revisa.join('\n')).toContain('hoy $4.200 por USDT, contra un promedio de $4.050');
    expect(view.revisa.join('\n')).toContain('primeros $300.000');
  });

  it('lo que propone sale de income_split, fx_alert y bill_reminder del seed', () => {
    const text = view.propone.join('\n');
    expect(text).toContain('apartar 15% para impuestos y 20% para tu ahorro');
    expect(text).toContain('cambiar $3.000.000 a pesos para el mes');
    expect(text).toContain('3% o más sobre el promedio del mes: cambiar el 50% de tus dólares libres');
    expect(text).toContain('si tienes al menos USD 50 libres');
    expect(text).toContain('un día antes: Arriendo (parte de Francisco) ($1.100.000, día 1) y Internet ($89.900, día 30)');
  });

  it('lo que no hace: los topes del seed (D15)', () => {
    expect(view.noHace.join('\n')).toContain('$8.000.000 al día y $15.000.000 al mes');
    expect(view.noHace.join('\n')).toContain('sin tu código de Belo no se mueve nada');
  });

  it('saldo ocioso y redondeo aparecen, prendidos desde D31', () => {
    expect(view.propone).toContain(
      'Si tus pesos llevan 4 horas sin moverse: pasar a dólares el 50% de lo que tienes por encima del colchón, como ahorro.',
    );
    expect(view.propone).toContain('Redondear tus gastos del día a $10.000 y, a las 20:00, apartar la diferencia en un sobre de microahorro.');
  });

  it('si se apagan, sus líneas no aparecen', () => {
    const off = rules.map((r) => (r.type === 'idle_balance' || r.type === 'round_up' ? { ...r, active: false } : r));
    const text = describeRules({ rules: off, bills: seed.bills, fx }).propone.join('\n');
    expect(text).not.toMatch(/redonde|sin moverse/i);
  });
});

describe('H-70 sigue a las reglas cuando cambian', () => {
  it('si se apaga una regla, desaparece su línea', () => {
    const off = rules.map((r) => (r.type === 'fx_alert' ? { ...r, active: false } : r));
    expect(describeRules({ rules: off, bills: seed.bills, fx }).propone.join('\n')).not.toContain('promedio del mes');
  });

  it('otros valores se reflejan tal cual', () => {
    const changed = rules.map((r) =>
      r.type === 'daily_cap' ? { ...r, params: { amount: '2000000' } } : r.type === 'income_split' ? { ...r, params: { ...r.params, savePercent: '25' } } : r,
    );
    const view = describeRules({ rules: changed, bills: seed.bills, fx });
    expect(view.noHace.join('\n')).toContain('$2.000.000 al día');
    expect(view.propone.join('\n')).toContain('25% para tu ahorro');
  });

  it('un recordatorio creado en el chat sin monto ni belotag solo avisa', () => {
    const bills = [...seed.bills, { id: 'bill-1', name: 'Netflix', currency: 'COLt' as const, dueDay: 4 }];
    const text = describeRules({ rules, bills, fx }).propone.join('\n');
    expect(text).toContain('Arriendo (parte de Francisco) ($1.100.000, día 1)');
    expect(text).toContain('Avisarte un día antes de: Netflix (día 4). Esos los pagas tú.');
  });

  it('sin tasa, sin pagos fijos o con un parámetro raro no inventa datos', () => {
    const odd = rules.map((r) => (r.type === 'fx_alert' ? { ...r, params: { ...r.params, convertPercent: 'mitad' } } : r));
    const view = describeRules({ rules: odd, bills: [], fx: null });
    const text = Object.values(view).flat().join('\n');
    expect(text).not.toContain('USDT, contra un promedio');
    expect(view.propone.join('\n')).not.toContain('pagos fijos');
    expect(text).not.toContain('promedio del mes');
    expect(text).not.toMatch(/NaN|undefined/);
  });
});
