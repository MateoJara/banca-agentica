// Reglas de Laura que se pueden editar desde /reglas. Arrancan del seed (lauraSeed) y viajan con el
// estado compartido de la demo (Supabase, D11), igual que el orquestador y el vigía. Reiniciar la
// demo las devuelve al seed. La IA nunca llama esto: solo lo usan las acciones del servidor de /reglas.
import type { Rule, RuleType } from '@/contratos';
import { registerDemoPart } from '@/lib/db/demo-state';
import { lauraSeed } from '@/lib/db/seed-data';
import { isEditable, validateParams } from './schema';

type Shared = { rules?: Rule[] };
const globalForRules = globalThis as unknown as { rulesShared?: Shared };

function shared(): Shared {
  globalForRules.rulesShared ??= {};
  return globalForRules.rulesShared;
}

function seedRules(): Rule[] {
  return lauraSeed().rules.map((r, i) => ({ ...r, id: `seed-rule-${i}` }));
}

// Estado compartido entre instancias: undefined = arranque en frío o reinicio (vuelve al seed)
registerDemoPart('rules', {
  dump: () => shared().rules && structuredClone(shared().rules),
  load: (data) => {
    shared().rules = data ? structuredClone(data as Rule[]) : undefined;
  },
});

export class RuleError extends Error {}

/** Reglas de la persona (copia). Las de otros usuarios no existen en la demo. */
export function getRules(userId: string): Rule[] {
  const list = (shared().rules ??= seedRules());
  return structuredClone(list.filter((r) => r.userId === userId));
}

export type RuleChange = { params?: Record<string, unknown>; active?: boolean };

/**
 * Aplica cambios a una o varias reglas de forma atómica: si algo no valida, no se guarda nada.
 * Lanza RuleError con un mensaje para mostrar. Devuelve las reglas ya guardadas.
 */
export function saveRules(userId: string, changes: { type: RuleType; change: RuleChange }[]): Rule[] {
  const current = (shared().rules ??= seedRules());
  const draft = structuredClone(current);

  for (const { type, change } of changes) {
    if (!isEditable(type)) throw new RuleError('Esa regla no se edita aquí');
    const rule = draft.find((r) => r.userId === userId && r.type === type);
    if (!rule) throw new RuleError('No encontré esa regla');
    if (change.params) {
      const checked = validateParams(type, { ...rule.params, ...change.params });
      if (!checked.ok) throw new RuleError(checked.error);
      rule.params = checked.params;
    }
    if (change.active !== undefined) rule.active = change.active;
  }

  // El tope diario no puede pasar del mensual (se revisa con todos los cambios ya aplicados)
  const cap = (t: 'daily_cap' | 'monthly_cap') =>
    Number(draft.find((r) => r.userId === userId && r.type === t)?.params.amount ?? NaN);
  if (cap('daily_cap') > cap('monthly_cap')) throw new RuleError('El tope diario no puede ser mayor que el mensual');

  shared().rules = draft;
  return structuredClone(draft.filter((r) => r.userId === userId));
}

/** Cambia los parámetros y/o pausa una regla. */
export function saveRule(userId: string, type: RuleType, change: RuleChange): Rule {
  return saveRules(userId, [{ type, change }]).find((r) => r.type === type)!;
}

/** Vuelve las reglas al seed (Reiniciar demo). */
export function resetRules(): void {
  shared().rules = undefined;
}

/** Configuración del vigía que sale de las reglas activas (horas quieto y hora del lote). */
export function watcherConfigFromRules(userId: string): { idleHours?: string; batchAt?: string } {
  const rules = getRules(userId).filter((r) => r.active);
  return {
    idleHours: rules.find((r) => r.type === 'idle_balance')?.params.idleHours,
    batchAt: rules.find((r) => r.type === 'round_up')?.params.batchAt,
  };
}
