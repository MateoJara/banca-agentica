// H-36 dividir la cuenta y mandarle plata a un contacto.
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { franciscoInitialState } from '@/lib/belo/francisco';
import type { Contact } from '@/lib/belo';
import { buildSendDraft, buildSplitDraft, resolveContact, splitShare } from './transfers';

const contacts = franciscoInitialState().contacts; // Mamá @mama-francisco, Sofi @sofi, Estudio Norte
const mama = contacts.find((c) => c.belotag === '@mama-francisco')!;
const sofi = contacts.find((c) => c.belotag === '@sofi')!;
const NOW = '2026-11-28T16:00:00-05:00';
const balance = { amount: '1450000.00', currency: 'COLt' as const };

describe('H-36 contactos', () => {
  it('encuentra por nombre con o sin tilde y por belotag', () => {
    expect(resolveContact(contacts, 'mamá')).toEqual({ kind: 'found', contact: mama });
    expect(resolveContact(contacts, 'MAMA')).toEqual({ kind: 'found', contact: mama });
    expect(resolveContact(contacts, '@sofi')).toEqual({ kind: 'found', contact: sofi });
    expect(resolveContact(contacts, 'sofi')).toEqual({ kind: 'found', contact: sofi });
    expect(resolveContact(contacts, 'estudio')).toMatchObject({ kind: 'found', contact: { belotag: '@estudio-norte' } });
  });

  it('no adivina si hay dos posibles ni inventa si no existe', () => {
    const two: Contact[] = [...contacts, { id: 'ct-sofia', name: 'Sofía', belotag: '@sofia-r' }];
    expect(resolveContact(two, 'sof')).toMatchObject({ kind: 'ambiguous' });
    expect(resolveContact(contacts, 'papá')).toEqual({ kind: 'none' });
    expect(resolveContact(contacts, '  ')).toEqual({ kind: 'none' });
  });
});

describe('H-36 mándale', () => {
  it('"mándale 50 mil a mamá" arma la transferencia por belotag', () => {
    const p = buildSendDraft({ userId: 'francisco', contact: mama, amount: { amount: '50000.00', currency: 'COLt' }, balance, now: NOW })!;
    expect(p).toMatchObject({
      ruleType: 'manual_transfer',
      action: 'transfer_belotag',
      amount: { amount: '50000.00', currency: 'COLt' },
      to: { belotag: '@mama-francisco' },
      balanceAfter: { amount: '1400000.00', currency: 'COLt' },
      calculation: '50.000 a Mamá (@mama-francisco)',
    });
  });

  it('el mismo pedido en el mismo minuto tiene la misma llave (doble envío)', () => {
    const a = buildSendDraft({ userId: 'francisco', contact: mama, amount: { amount: '50000', currency: 'COLt' }, balance, now: NOW })!;
    const b = buildSendDraft({ userId: 'francisco', contact: mama, amount: { amount: '50000.00', currency: 'COLt' }, balance, now: '2026-11-28T16:00:40-05:00' })!;
    const c = buildSendDraft({ userId: 'francisco', contact: mama, amount: { amount: '50000.00', currency: 'COLt' }, balance, now: '2026-11-28T16:01:00-05:00' })!;
    expect(a.idemKey).toBe(b.idemKey);
    expect(a.idemKey).not.toBe(c.idemKey);
  });

  it('rechaza "50.000" con punto de miles en vez de leerlo como 50 pesos', () => {
    const base = { userId: 'francisco', contact: mama, balance, now: NOW };
    expect(() => buildSendDraft({ ...base, amount: { amount: '50.000', currency: 'COLt' } })).toThrow();
    expect(() =>
      buildSplitDraft({ ...base, contact: sofi, total: { amount: '180.000', currency: 'COLt' }, people: 4 }),
    ).toThrow();
  });

  it('no propone si no alcanza, si es cero o en otra moneda', () => {
    const base = { userId: 'francisco', contact: mama, balance, now: NOW };
    expect(buildSendDraft({ ...base, amount: { amount: '2000000.00', currency: 'COLt' } })).toBeNull();
    expect(buildSendDraft({ ...base, amount: { amount: '0.00', currency: 'COLt' } })).toBeNull();
    expect(buildSendDraft({ ...base, amount: { amount: '10.00', currency: 'USDT' } })).toBeNull();
  });
});

describe('H-36 dividir la cuenta', () => {
  it('"divide 180 mil entre 4, pagó @sofi": Francisco le paga 45.000 a Sofi', () => {
    const p = buildSplitDraft({ userId: 'francisco', contact: sofi, total: { amount: '180000.00', currency: 'COLt' }, people: 4, balance, now: NOW })!;
    expect(p.amount.amount).toBe('45000.00');
    expect(p.to).toEqual({ belotag: '@sofi' });
    expect(p.calculation).toBe('180.000 ÷ 4 = 45.000: tu parte para Sofi (@sofi)');
    expect(p.inputs).toMatchObject({ kind: 'split', total: '180000.00', people: '4' });
  });

  it('si no da exacto, redondea hacia arriba al peso y lo dice', () => {
    expect(splitShare(new Decimal('100000'), 3).toFixed()).toBe('33334');
    const p = buildSplitDraft({ userId: 'francisco', contact: sofi, total: { amount: '100000.00', currency: 'COLt' }, people: 3, balance, now: NOW })!;
    expect(p.calculation).toContain('redondeado hacia arriba al peso');
  });

  it('rechaza un número de personas fuera de rango', () => {
    expect(() => splitShare(new Decimal('100000'), 1)).toThrow();
    expect(() => splitShare(new Decimal('100000'), 2.5)).toThrow();
    expect(() => splitShare(new Decimal('100000'), 21)).toThrow();
  });
});
