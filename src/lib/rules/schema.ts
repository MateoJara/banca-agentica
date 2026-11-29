// Validación de las reglas que Laura edita en /reglas. Los montos viajan como string decimal sin
// separadores de miles ("300000"); los formularios quitan los puntos antes de llegar aquí.
import { z } from 'zod';
import type { RuleType } from '@/contratos';

// Reglas que se pueden editar (la quincena y los pedidos manuales no se configuran aquí)
export const EDITABLE_RULES = ['idle_balance', 'round_up', 'daily_cap', 'monthly_cap'] as const;
export type EditableRule = (typeof EDITABLE_RULES)[number];

export function isEditable(type: RuleType): type is EditableRule {
  return (EDITABLE_RULES as readonly string[]).includes(type);
}

const MAX_PESOS = 1_000_000_000;

// Entero de pesos entre min y max, como texto
const pesos = (label: string, min: number, max = MAX_PESOS) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label}: escríbelo solo con números, sin puntos ni comas`)
    .refine((v) => Number(v) >= min && Number(v) <= max, `${label} debe estar entre ${min.toLocaleString('es-CO')} y ${max.toLocaleString('es-CO')}`);

const integerBetween = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label}: escríbelo solo con números`)
    .refine((v) => Number(v) >= min && Number(v) <= max, `${label} debe estar entre ${min} y ${max}`);

const schemas = {
  idle_balance: z.object({
    cushion: pesos('El colchón', 0),
    idleHours: integerBetween('Las horas quieto', 1, 72),
    percent: integerBetween('El porcentaje', 1, 100),
  }),
  round_up: z.object({
    multiple: pesos('El múltiplo de redondeo', 1_000, 100_000),
    batchAt: z
      .string()
      .trim()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora del lote va como HH:MM, por ejemplo 20:00'),
  }),
  daily_cap: z.object({ amount: pesos('El tope diario', 1_000) }),
  monthly_cap: z.object({ amount: pesos('El tope mensual', 1_000) }),
} satisfies Record<EditableRule, z.ZodType>;

export type ParamsResult = { ok: true; params: Record<string, string> } | { ok: false; error: string };

/** Valida los parámetros de una regla. Devuelve solo los campos conocidos, ya limpios. */
export function validateParams(type: EditableRule, input: Record<string, unknown>): ParamsResult {
  const parsed = schemas[type].safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' };
  return { ok: true, params: parsed.data as Record<string, string> };
}

/** Campos de cada regla, en el orden en que se muestran en el formulario. */
export const RULE_FIELDS: Record<EditableRule, readonly string[]> = {
  idle_balance: ['cushion', 'idleHours', 'percent'],
  round_up: ['multiple', 'batchAt'],
  daily_cap: ['amount'],
  monthly_cap: ['amount'],
};
