// Vista previa del próximo pago en /reglas (P2): con lo que Francisco está escribiendo, qué le propondría el
// agente cuando le llegue su pago en dólares y si algún tope lo frenaría. Usa las MISMAS funciones del
// motor que el agente (evaluateIncomeSplit y applyCaps), así que lo que ve es lo que va a pasar.
// Función pura: corre en el navegador mientras escribe, sin guardar nada.
// Supone un día sin otros movimientos (los topes empiezan en cero).
import Decimal from 'decimal.js';
import type { Rule } from '@/contratos';
import { applyCaps, capRoom, copValue } from '@/lib/engine/caps';
import { evaluateIncomeSplit } from '@/lib/engine/income-split';
import { toAmountText } from '@/lib/engine/money';
import { crossCheck, RulesEditSchema, type EditableField } from './edit';

// Los campos del formulario que cambian el reparto o los topes
/**
 * Income-split redondea los dólares hacia arriba para que alcancen los pesos del mes, así que a .200 llegan
 * $3.000.018. En pantalla se muestra "unos $3.000.000" si lo que sobra es menos de un dólar. El motor no cambia.
 */
export function shownPesos(pesos: string, monthlyPesos: string | undefined, rate: string): { pesosShown: string; approx: boolean } {
  const extra = monthlyPesos ? new Decimal(pesos).minus(monthlyPesos) : new Decimal(0);
  if (monthlyPesos && extra.gt(0) && extra.lt(rate)) return { pesosShown: new Decimal(monthlyPesos).toFixed(2), approx: true };
  return { pesosShown: pesos, approx: false };
}

export const PREVIEW_FIELDS = ['taxPercent', 'savePercent', 'monthlyPesos', 'dailyCap', 'monthlyCap'] as const;
export type PreviewField = (typeof PREVIEW_FIELDS)[number];

export type PreviewInput = {
  form: Partial<Record<PreviewField, string>>; // lo que está escrito, como lo escribió ("3.000.000", "22,5")
  saved: Partial<Record<EditableField, string>>; // lo guardado, para los campos vacíos
  income: string; // pago en dólares ("1800.00")
  rate: string; // pesos por dólar ("4000.00")
  now: string;
};

export type SplitPreview =
  | { kind: 'invalid'; errors: string[] }
  | { kind: 'none' } // con estos números no hay nada que cambiar a pesos
  | {
      kind: 'ok' | 'blocked';
      tax: string;
      save: string;
      toPesos: string; // USD que se cambian
      pesos: string; // lo que llega en pesos
      pesosShown: string; // lo que se muestra: los pesos del mes si el redondeo de los dólares pasó por centavos de dólar
      approx: boolean; // true = "unos" (llega un poco más por el redondeo hacia arriba de income-split)
      free: string; // USD que quedan libres
      cap?: { binding: 'daily' | 'monthly'; limit: string }; // solo si está frenado
    };

export function previewSplit(input: PreviewInput): SplitPreview {
  // Mismo formato y validación que al guardar (edit.ts). Vacío = lo guardado.
  const values: Partial<Record<EditableField, string>> = { ...input.saved };
  const errors: string[] = [];
  for (const f of PREVIEW_FIELDS) {
    const raw = input.form[f]?.trim();
    if (!raw) continue;
    const parsed = RulesEditSchema.shape[f].safeParse(raw);
    if (parsed.success && parsed.data !== undefined) values[f] = parsed.data;
    else errors.push(parsed.success ? 'Dato inválido' : parsed.error.issues[0].message);
  }
  errors.push(...crossCheck(values));
  if (errors.length > 0) return { kind: 'invalid', errors };

  const rule: Rule = {
    id: 'preview',
    userId: 'preview',
    type: 'income_split',
    active: true,
    params: {
      taxPercent: values.taxPercent ?? '0',
      savePercent: values.savePercent ?? '0',
      taxEnvelopeId: 'env-impuestos',
      saveEnvelopeId: 'env-ahorro',
      ...(values.monthlyPesos ? { monthlyPesos: values.monthlyPesos } : {}),
    },
  };
  const draft = evaluateIncomeSplit({
    userId: 'preview',
    rule,
    event: { kind: 'income_detected', txId: 'preview', amount: { amount: input.income, currency: 'USDT' }, at: input.now },
    usdtBalance: { amount: input.income, currency: 'USDT' },
    copPerUsdt: input.rate,
    existingIdemKeys: new Set(),
  });
  if (!draft) return { kind: 'none' };

  const base = {
    tax: draft.inputs.tax,
    save: draft.inputs.save,
    toPesos: draft.amount.amount,
    pesos: draft.inputs.copEquivalent,
    ...shownPesos(draft.inputs.copEquivalent, values.monthlyPesos, input.rate),
    free: draft.inputs.free,
  };
  const limits = { daily: values.dailyCap ?? '0', monthly: values.monthlyCap ?? '0' };
  const fresh = { today: '0.00', month: '0.00' };
  if (applyCaps(draft, limits, fresh)) return { kind: 'ok', ...base };
  const room = capRoom(limits, fresh);
  return { kind: 'blocked', ...base, pesos: toAmountText(copValue(draft)!), cap: { binding: room.binding, limit: toAmountText(room.limit) } };
}
