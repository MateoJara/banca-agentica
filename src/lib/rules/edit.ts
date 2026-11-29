// H-71 Qué puede cambiar Francisco de sus reglas y cómo se valida. Solo parámetros de reglas que ya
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
  // Saldo ocioso y redondeo (prendidos desde D31): Francisco cambia horas, porcentaje, múltiplo y hora del lote
  idleHours: { rule: 'idle_balance', param: 'idleHours', kind: 'hours', label: 'Saldo ocioso: horas sin movimiento' },
  idlePercent: { rule: 'idle_balance', param: 'percent', kind: 'percent', label: 'Saldo ocioso: % del excedente que propone ahorrar' },
  roundMultiple: { rule: 'round_up', param: 'multiple', kind: 'money', label: 'Redondeo: múltiplo al que redondea' },
  roundBatchAt: { rule: 'round_up', param: 'batchAt', kind: 'time', label: 'Redondeo: hora del lote (HH:MM, hora de Colombia)' },
  dailyCap: { rule: 'daily_cap', param: 'amount', kind: 'money', label: 'Tope al día' },
  monthlyCap: { rule: 'monthly_cap', param: 'amount', kind: 'money', label: 'Tope al mes' },
} as const satisfies Record<string, { rule: RuleType; param: string; kind: 'money' | 'percent' | 'hours' | 'time'; label: string }>;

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

// Horas enteras entre 1 y 72
const HoursInput = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => /^\d{1,2}$/.test(s) && Number(s) >= 1 && Number(s) <= 72, 'Escribe las horas, entre 1 y 72');

// "20:00" (hora de Colombia)
const TimeInput = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s), 'Escribe la hora como HH:MM, por ejemplo 20:00');

// Solo los campos que llegan con algo escrito; los vacíos no cambian nada
export const RulesEditSchema = z
  .object({
    cushion: MoneyInput.optional(),
    taxPercent: PercentInput.optional(),
    savePercent: PercentInput.optional(),
    monthlyPesos: MoneyInput.optional(),
    minAboveAvgPercent: PercentInput.optional(),
    convertPercent: PercentInput.optional(),
    idleHours: HoursInput.optional(),
    idlePercent: PercentInput.optional(),
    roundMultiple: MoneyInput.optional(),
    roundBatchAt: TimeInput.optional(),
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
  const idlePct = d('idlePercent');
  if (idlePct && idlePct.lte(0)) errors.push('El porcentaje del saldo ocioso tiene que ser mayor que cero.');
  const multiple = d('roundMultiple');
  if (multiple && (multiple.lt(1000) || multiple.gt(100000))) errors.push('El redondeo va a múltiplos de entre $1.000 y $100.000.');
  const convert = d('convertPercent');
  if (convert && convert.lte(0)) errors.push('Lo que se cambia del dólar tiene que ser más de 0%.');
  return errors;
}
