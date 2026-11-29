// H-71 Qué puede cambiar Laura de sus reglas y cómo se valida. Solo parámetros de reglas que ya
// existen en main: no crea reglas, no las prende ni las apaga y no cambia lógica del motor.
import Decimal from 'decimal.js';
import { z } from 'zod';
import type { RuleType } from '@/contratos';

// Campo del formulario → regla y parámetro que cambia
export const EDITABLE = {
  cushion: { rule: 'idle_balance', param: 'cushion', kind: 'money', label: 'Colchón (lo que nunca te propone tocar)' },
  taxPercent: { rule: 'income_split', param: 'taxPercent', kind: 'percent', label: 'Impuestos del pago en dólares (%)' },
  savePercent: { rule: 'income_split', param: 'savePercent', kind: 'percent', label: 'Ahorro del pago en dólares (%)' },
  monthlyPesos: { rule: 'income_split', param: 'monthlyPesos', kind: 'money', label: 'Pesos para el mes' },
  minAboveAvgPercent: { rule: 'fx_alert', param: 'minAboveAvgPercent', kind: 'percent', label: 'Avisarme si el dólar sube sobre el promedio (%)' },
  convertPercent: { rule: 'fx_alert', param: 'convertPercent', kind: 'percent', label: 'Cuánto de lo libre cambiar (%)' },
  dailyCap: { rule: 'daily_cap', param: 'amount', kind: 'money', label: 'Tope al día' },
  monthlyCap: { rule: 'monthly_cap', param: 'amount', kind: 'money', label: 'Tope al mes' },
} as const satisfies Record<string, { rule: RuleType; param: string; kind: 'money' | 'percent'; label: string }>;

export type EditableField = keyof typeof EDITABLE;
export const EDITABLE_FIELDS = Object.keys(EDITABLE) as EditableField[];

// Pesos enteros escritos como en Colombia: "300000", "300.000" o "$ 300.000" → "300000".
// Aquí el punto solo puede ser de miles: el formulario no acepta centavos.
const MoneyInput = z
  .string()
  .transform((s) => s.replace(/[$\s.]/g, ''))
  .refine((s) => /^\d{1,12}$/.test(s), 'Escribe solo pesos enteros, por ejemplo 300.000');

// "15", "12,5" o "12.5" → "15" | "12.5"
const PercentInput = z
  .string()
  .transform((s) => s.trim().replace(',', '.').replace(/%$/, ''))
  .refine((s) => /^\d{1,3}(\.\d{1,2})?$/.test(s), 'Escribe un porcentaje, por ejemplo 15 o 12,5')
  // Zod corre todas las validaciones: esta solo mira números que ya pasaron la de arriba
  .refine((s) => !/^\d{1,3}(\.\d{1,2})?$/.test(s) || new Decimal(s).lte(100), 'El porcentaje no puede pasar de 100');

// Solo los campos que llegan con algo escrito; los vacíos no cambian nada
export const RulesEditSchema = z
  .object({
    cushion: MoneyInput.optional(),
    taxPercent: PercentInput.optional(),
    savePercent: PercentInput.optional(),
    monthlyPesos: MoneyInput.optional(),
    minAboveAvgPercent: PercentInput.optional(),
    convertPercent: PercentInput.optional(),
    dailyCap: MoneyInput.optional(),
    monthlyCap: MoneyInput.optional(),
  })
  .strict() satisfies z.ZodType<Partial<Record<EditableField, string>>, unknown>;

export type RulesEdit = Partial<Record<EditableField, string>>;

// Reglas entre campos, con los valores que quedarían (lo que cambia + lo que ya había)
export function crossCheck(values: Partial<Record<EditableField, string>>): string[] {
  const errors: string[] = [];
  const d = (f: EditableField) => (values[f] !== undefined ? new Decimal(values[f]!) : null);
  const tax = d('taxPercent');
  const save = d('savePercent');
  if (tax && save && tax.plus(save).gte(100)) errors.push('Impuestos más ahorro tiene que ser menos de 100%.');
  const daily = d('dailyCap');
  const monthly = d('monthlyCap');
  if (daily && daily.lte(0)) errors.push('El tope al día tiene que ser mayor que cero.');
  if (monthly && monthly.lte(0)) errors.push('El tope al mes tiene que ser mayor que cero.');
  if (daily && monthly && daily.gt(monthly)) errors.push('El tope al día no puede ser mayor que el tope al mes.');
  const convert = d('convertPercent');
  if (convert && convert.lte(0)) errors.push('Lo que se cambia del dólar tiene que ser más de 0%.');
  return errors;
}
