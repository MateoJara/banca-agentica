// H-72 Corre el mismo día de Francisco (guion v2) con cada perfil, usando las funciones del motor que ya
// están en main: evaluateIncomeSplit, applyCaps y evaluateFxAlert. Todo en memoria: no guarda nada, no
// crea propuestas y no toca el estado de la demo. Supone que Francisco aprueba cada propuesta.
import Decimal from 'decimal.js';
import type { Rule } from '@/contratos';
import { INITIAL_FX, FRANCISCO_ID, franciscoInitialState } from '@/lib/belo/francisco';
import { franciscoSeed } from '@/lib/db/seed-data';
import { applyCaps, capLimitsFromRules, capRoom, copValue, sumMoved, type MovedItem } from '@/lib/engine/caps';
import { evaluateFxAlert } from '@/lib/engine/fx-alert';
import type { ProposalDraft } from '@/lib/engine/idle-balance';
import { evaluateIncomeSplit } from '@/lib/engine/income-split';
import { toAmountText, toDecimal } from '@/lib/engine/money';
import { PROFILES, profileRules, type Profile } from './profiles';
import { projectSavings, type Projection } from './projection';

// Los dos datos del guion v2 (docs/GUION.md, src/e2e/guion.test.ts). Lo demás sale del seed.
export const SCENARIO = {
  incomeUsdt: '1800.00',
  incomeAt: '2026-11-28T09:00:00-05:00',
  highRate: '4200.00',
  highAt: '2026-11-28T15:00:00-05:00',
} as const;

export type Step =
  | { status: 'propuesta'; draft: ProposalDraft; pesos: string }
  | { status: 'frenada'; reason: string }
  | { status: 'sin_propuesta'; reason: string };

export type ProfileResult = {
  profile: Profile;
  rules: Rule[];
  split: Step;
  fx: Step;
  end: { colt: string; usdt: string; reservedUsdt: string }; // si Francisco aprueba todo
  projection: Projection; // 3, 6 y 12 meses repitiendo el reparto del pago
};

const active = (rules: Rule[], type: Rule['type']) => rules.find((r) => r.type === type && r.active);

export function runProfile(profile: Profile): ProfileResult {
  const rules = profileRules(profile);
  const limits = capLimitsFromRules(rules);
  const start = franciscoInitialState().balances;
  let colt = toDecimal(start.find((b) => b.currency === 'COLt')!.available);
  let usdt = toDecimal(start.find((b) => b.currency === 'USDT')!.available);
  // Lo que ya está marcado en sobres en dólares (seed): el agente no lo toca
  let reserved = franciscoSeed()
    .envelopes.filter((e) => e.currency === 'USDT')
    .reduce((sum, e) => sum.plus(toDecimal(e.balance)), new Decimal(0));
  const moved: MovedItem[] = [];
  const keys = new Set<string>();

  // 1. Llega el pago en dólares
  usdt = usdt.plus(toDecimal(SCENARIO.incomeUsdt));
  let split: Step;
  const splitRule = active(rules, 'income_split');
  const splitDraft = splitRule
    ? evaluateIncomeSplit({
        userId: FRANCISCO_ID,
        rule: splitRule,
        event: { kind: 'income_detected', txId: 'pago-guion', amount: { amount: SCENARIO.incomeUsdt, currency: 'USDT' }, at: SCENARIO.incomeAt },
        usdtBalance: { amount: toAmountText(usdt), currency: 'USDT' },
        copPerUsdt: INITIAL_FX.copPerUsdt,
        existingIdemKeys: keys,
      })
    : null;
  if (!splitDraft) {
    split = { status: 'sin_propuesta', reason: 'El reparto del pago está apagado o no aplica.' };
  } else if (!applyCaps(splitDraft, limits, sumMoved(moved, SCENARIO.incomeAt))) {
    // Nombra el tope que de verdad lo frena (el que deja menos espacio)
    const room = capRoom(limits, sumMoved(moved, SCENARIO.incomeAt));
    split = {
      status: 'frenada',
      reason: `Pasaría a pesos $${fmt(copValue(splitDraft)!)} y el tope ${room.binding === 'daily' ? 'al día' : 'al mes'} deja $${fmt(room.amount)}: el agente no lo propone.`,
    };
  } else {
    const pesos = copValue(splitDraft)!;
    split = { status: 'propuesta', draft: splitDraft, pesos: toAmountText(pesos) };
    keys.add(splitDraft.idemKey);
    moved.push({ amount: { amount: toAmountText(pesos), currency: 'COLt' }, at: SCENARIO.incomeAt });
    usdt = usdt.minus(toDecimal(splitDraft.amount.amount));
    colt = colt.plus(pesos);
    for (const e of splitDraft.envelopes ?? []) reserved = reserved.plus(toDecimal(e.amount.amount));
  }

  // 2. El dólar sube
  let fx: Step;
  const fxRule = active(rules, 'fx_alert');
  const fxDraft = fxRule
    ? evaluateFxAlert({
        userId: FRANCISCO_ID,
        rule: fxRule,
        event: { kind: 'fx_rate', copPerUsdt: SCENARIO.highRate, avg30d: INITIAL_FX.avg30d, at: SCENARIO.highAt },
        usdtBalance: { amount: toAmountText(usdt), currency: 'USDT' },
        reservedUsdt: toAmountText(reserved),
        now: SCENARIO.highAt,
        existingIdemKeys: keys,
      })
    : null;
  if (!fxDraft) {
    const above = toDecimal(SCENARIO.highRate).minus(INITIAL_FX.avg30d).div(INITIAL_FX.avg30d).times(100);
    const need = fxRule?.params.minAboveAvgPercent;
    fx = {
      status: 'sin_propuesta',
      reason: need
        ? `El dólar está ${above.toDecimalPlaces(1, Decimal.ROUND_DOWN).toFixed().replace('.', ',')}% sobre el promedio y este perfil espera ${need.replace('.', ',')}%: no avisa.`
        : 'La alerta del dólar está apagada.',
    };
  } else if (!applyCaps(fxDraft, limits, sumMoved(moved, SCENARIO.highAt))) {
    fx = { status: 'frenada', reason: 'El cambio no cabe en lo que queda del tope del día.' };
  } else {
    const pesos = copValue(fxDraft)!;
    fx = { status: 'propuesta', draft: fxDraft, pesos: toAmountText(pesos) };
    usdt = usdt.minus(toDecimal(fxDraft.amount.amount));
    colt = colt.plus(pesos);
  }

  // 3. Si cada mes pasa lo mismo: lo que el reparto aparta para ahorro e impuestos (0 si un tope lo frena)
  const saveEnvelope = franciscoSeed().envelopes.find((e) => `env-${e.name.toLowerCase()}` === splitRule?.params.saveEnvelopeId);
  const projection = projectSavings({
    savePerMonth: split.status === 'propuesta' ? split.draft.inputs.save : '0.00',
    taxPerMonth: split.status === 'propuesta' ? split.draft.inputs.tax : '0.00',
    savedNow: saveEnvelope?.balance ?? '0.00',
    goal:
      saveEnvelope?.target && splitRule
        ? { target: saveEnvelope.target, income: SCENARIO.incomeUsdt, savePercent: splitRule.params.savePercent, now: SCENARIO.incomeAt }
        : null,
  });

  return {
    profile,
    rules,
    split,
    fx,
    end: { colt: toAmountText(colt), usdt: toAmountText(usdt), reservedUsdt: toAmountText(reserved) },
    projection,
  };
}

export function compareProfiles(): ProfileResult[] {
  return PROFILES.map(runProfile);
}

function fmt(d: Decimal): string {
  return d.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
