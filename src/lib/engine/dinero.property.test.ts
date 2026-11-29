// H-73 Pruebas de propiedades del dinero: miles de casos al azar comprueban que el motor nunca propone
// más de lo que hay ni pasa un tope, que las cuentas cuadran al centavo y que ningún monto sale con más
// de dos decimales. Usan las funciones del motor tal como están en main (no las cambian).
import Decimal from 'decimal.js';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { applyCaps, capRoom, type CapLimits, type MovedTotals } from './caps';
import { evaluateFxAlert } from './fx-alert';
import { evaluateIdleBalance, type ProposalDraft } from './idle-balance';
import { evaluateIncomeSplit } from './income-split';
import { splitShare } from './transfers';

const RUNS = { numRuns: 1500 };
const TWO_DECIMALS = /^\d+\.\d{2}$/;

// Montos como string decimal con dos decimales, a partir de centavos enteros (nunca number para plata)
const cents = (max: number) => fc.integer({ min: 0, max }).map((c) => new Decimal(c).div(100).toFixed(2));
const positiveCents = (max: number) => fc.integer({ min: 1, max }).map((c) => new Decimal(c).div(100).toFixed(2));
const pesos = (max: number) => fc.integer({ min: 1, max }).map(String);
const percent = fc.integer({ min: 1, max: 100 }).map(String);
const d = (s: string) => new Decimal(s);

const rule = (type: Rule['type'], params: Record<string, string>): Rule => ({ id: type, userId: 'francisco', type, params, active: true });

describe('H-73 topes (applyCaps)', () => {
  const draftCop = (amount: string, balanceAfter: string): ProposalDraft => ({
    userId: 'francisco',
    ruleType: 'idle_balance',
    action: 'convert',
    amount: { amount, currency: 'COLt' },
    to: { currency: 'USDT' },
    inputs: {},
    calculation: 'x',
    balanceAfter: { amount: balanceAfter, currency: 'COLt' },
    idemKey: 'k',
  });

  it('nunca deja una propuesta en pesos por encima del espacio que dejan los topes', () => {
    fc.assert(
      fc.property(positiveCents(5_000_000_000), cents(5_000_000_000), pesos(20_000_000), pesos(50_000_000), cents(30_000_000_00), (amount, after, daily, monthly, today) => {
        const limits: CapLimits = { daily, monthly };
        const moved: MovedTotals = { today, month: d(today).plus(1000).toFixed(2) };
        const out = applyCaps(draftCop(amount, after), limits, moved);
        const room = capRoom(limits, moved).amount;
        if (out === null) return room.lt(1) || d(amount).gt(room); // solo se cae si no queda ni un peso
        expect(d(out.amount.amount).lte(room)).toBe(true);
        expect(d(out.amount.amount).lte(d(amount))).toBe(true);
        // Lo que se recorta vuelve al saldo final: monto + saldo final se conserva
        expect(d(out.amount.amount).plus(out.balanceAfter.amount).eq(d(amount).plus(after))).toBe(true);
        expect(out.amount.amount).toMatch(TWO_DECIMALS);
        return true;
      }),
      RUNS,
    );
  });

  it('una propuesta en dólares no se recorta: o cabe entera en pesos o no se crea', () => {
    fc.assert(
      fc.property(positiveCents(100_000_00), pesos(20_000_000), pesos(5_000_000), (usdt, copEquivalent, daily) => {
        const draft: ProposalDraft = { ...draftCop('1.00', '0.00'), amount: { amount: usdt, currency: 'USDT' }, inputs: { copEquivalent: `${copEquivalent}.00` } };
        const limits = { daily, monthly: '999999999' };
        const out = applyCaps(draft, limits, { today: '0.00', month: '0.00' });
        if (out) {
          expect(out).toBe(draft);
          expect(d(copEquivalent).lte(d(daily))).toBe(true);
        } else {
          expect(d(copEquivalent).gt(d(daily))).toBe(true);
        }
      }),
      RUNS,
    );
  });
});

describe('H-73 reparto del pago en dólares (D15)', () => {
  it('impuestos + ahorro + a pesos + libres = pago, sin negativos y al centavo', () => {
    fc.assert(
      fc.property(
        positiveCents(20_000_00),
        cents(5_000_00),
        fc.integer({ min: 0, max: 49 }),
        fc.integer({ min: 0, max: 49 }),
        pesos(20_000_000),
        fc.integer({ min: 100_00, max: 9_000_00 }).map((c) => new Decimal(c).div(100).toFixed(2)),
        (income, before, tax, save, monthly, rate) => {
          const balance = d(before).plus(income).toFixed(2);
          const out = evaluateIncomeSplit({
            userId: 'francisco',
            rule: rule('income_split', { taxPercent: String(tax), savePercent: String(save), taxEnvelopeId: 'env-impuestos', saveEnvelopeId: 'env-ahorro', monthlyPesos: monthly }),
            event: { kind: 'income_detected', txId: 't', amount: { amount: income, currency: 'USDT' }, at: '2026-11-28T09:00:00-05:00' },
            usdtBalance: { amount: balance, currency: 'USDT' },
            copPerUsdt: rate,
            existingIdemKeys: new Set(),
          });
          if (!out) return true;
          const { tax: t, save: s, free: f } = out.inputs;
          const toPesos = out.amount.amount;
          for (const v of [t, s, f, toPesos]) {
            expect(v).toMatch(TWO_DECIMALS);
            expect(d(v).gte(0)).toBe(true);
          }
          expect(d(t).plus(s).plus(toPesos).plus(f).eq(d(income))).toBe(true);
          // Nunca cambia más de lo que hay ni más de lo que llegó
          expect(d(toPesos).lte(d(balance))).toBe(true);
          expect(d(toPesos).lte(d(income))).toBe(true);
          // Los pesos son el cambio cortado hacia abajo al peso
          const expected = d(toPesos).times(rate).toDecimalPlaces(0, Decimal.ROUND_DOWN);
          expect(d(out.inputs.copEquivalent).eq(expected)).toBe(true);
          expect(d(out.balanceAfter.amount).eq(d(balance).minus(toPesos))).toBe(true);
          return true;
        },
      ),
      RUNS,
    );
  });
});

describe('H-73 alerta del dólar (D15)', () => {
  it('nunca toca lo apartado en sobres ni cambia más del porcentaje de lo libre', () => {
    fc.assert(
      fc.property(cents(20_000_00), cents(20_000_00), percent, fc.integer({ min: 3_000_00, max: 6_000_00 }), (balance, reserved, convert, rateCents) => {
        const rate = new Decimal(rateCents).div(100).toFixed(2);
        const out = evaluateFxAlert({
          userId: 'francisco',
          rule: rule('fx_alert', { minAboveAvgPercent: '0', convertPercent: convert, minFreeUsdt: '0' }),
          event: { kind: 'fx_rate', copPerUsdt: rate, avg30d: '3000.00', at: '2026-11-28T15:00:00-05:00' },
          usdtBalance: { amount: balance, currency: 'USDT' },
          reservedUsdt: reserved,
          now: '2026-11-28T15:00:00-05:00',
          existingIdemKeys: new Set(),
        });
        const free = Decimal.max(0, d(balance).minus(reserved));
        if (!out) return free.times(convert).div(100).lt(0.01);
        const amount = d(out.amount.amount);
        expect(out.amount.amount).toMatch(TWO_DECIMALS);
        expect(amount.gt(0)).toBe(true);
        expect(amount.lte(free.times(convert).div(100))).toBe(true);
        expect(d(out.balanceAfter.amount).gte(d(reserved))).toBe(true);
        expect(d(out.inputs.copEquivalent).eq(amount.times(rate).toDecimalPlaces(0, Decimal.ROUND_DOWN))).toBe(true);
        return true;
      }),
      RUNS,
    );
  });
});

describe('H-73 saldo ocioso y colchón', () => {
  it('nunca propone tocar el colchón', () => {
    fc.assert(
      fc.property(cents(50_000_000_00), pesos(10_000_000), percent, (balance, cushion, pct) => {
        const out = evaluateIdleBalance({
          userId: 'francisco',
          event: { kind: 'idle_balance', available: { amount: balance, currency: 'COLt' }, idleSince: '2026-11-28T08:00:00-05:00' },
          rule: rule('idle_balance', { cushion, idleHours: '4', percent: pct }),
          now: '2026-11-28T13:00:00-05:00',
          existingIdemKeys: new Set(),
        });
        if (!out) return true;
        expect(d(out.balanceAfter.amount).gte(d(cushion))).toBe(true);
        expect(d(out.amount.amount).plus(out.balanceAfter.amount).eq(d(balance))).toBe(true);
        expect(out.amount.amount).toMatch(TWO_DECIMALS);
        return true;
      }),
      RUNS,
    );
  });
});

describe('H-73 dividir la cuenta (H-36)', () => {
  it('la parte cubre el total y no pasa de un peso por persona de más', () => {
    fc.assert(
      fc.property(pesos(100_000_000), fc.integer({ min: 2, max: 20 }), (total, people) => {
        const share = splitShare(d(total), people);
        expect(share.isInteger()).toBe(true);
        expect(share.times(people).gte(d(total))).toBe(true);
        expect(share.minus(1).times(people).lt(d(total))).toBe(true);
      }),
      RUNS,
    );
  });
});
