// H-71 Reglas editables de Francisco. Guarda solo lo que él cambió (parámetros sobre las reglas del
// seed) en el estado de la demo, así cada sesión tiene las suyas (D16) y WhatsApp usa la fila `francisco`.
// Sin cambios, getRules devuelve exactamente las reglas del seed que ya están en main.
import type { Rule, RuleType } from '@/contratos';
import { registerDemoPart } from '@/lib/db/demo-state';
import { franciscoSeed } from '@/lib/db/seed-data';
import { nowIso } from '@/lib/watcher/clock';
import { crossCheck, EDITABLE, EDITABLE_FIELDS, RulesEditSchema, type EditableField } from './edit';

// Lo que Francisco cambió: tipo de regla → parámetros nuevos
type Overrides = Partial<Record<RuleType, Record<string, string>>>;

const globalForRules = globalThis as unknown as {
  rulesOverrides?: Overrides;
  rulesHistory?: RuleChangeSet[];
  rulesActive?: Partial<Record<RuleType, boolean>>;
};

// Reglas que Francisco puede prender y apagar en /reglas. Los topes no: son la red de seguridad y siempre van
export const TOGGLEABLE: readonly RuleType[] = ['income_split', 'fx_alert', 'bill_reminder', 'round_up', 'idle_balance'];

function activeOverrides(): Partial<Record<RuleType, boolean>> {
  globalForRules.rulesActive ??= {};
  return globalForRules.rulesActive;
}

function overrides(): Overrides {
  globalForRules.rulesOverrides ??= {};
  return globalForRules.rulesOverrides;
}

function seedRules(userId: string): Rule[] {
  const seed = franciscoSeed();
  return seed.user.id === userId ? seed.rules.map((r, i) => ({ ...r, id: `seed-rule-${i}` })) : [];
}

// Las reglas con lo que Francisco cambió encima. El orquestador, el pipeline y /reglas leen de aquí.
export function getRules(userId: string): Rule[] {
  const o = overrides();
  const a = activeOverrides();
  return seedRules(userId).map((r) => {
    const withParams = o[r.type] ? { ...r, params: { ...r.params, ...o[r.type] } } : r;
    const active = a[r.type];
    return active === undefined ? withParams : { ...withParams, active };
  });
}

/** Prende o apaga una regla. Solo las de TOGGLEABLE; los topes siempre quedan prendidos. */
export function setRuleActive(userId: string, type: RuleType, active: boolean): { ok: true } | { ok: false; error: string } {
  if (!TOGGLEABLE.includes(type)) return { ok: false, error: 'Esa regla no se puede apagar.' };
  if (!seedRules(userId).some((r) => r.type === type)) return { ok: false, error: 'Usuario desconocido.' };
  activeOverrides()[type] = active;
  return { ok: true };
}

// Valores actuales de los campos editables (para llenar el formulario)
export function currentValues(userId: string): Partial<Record<EditableField, string>> {
  const rules = getRules(userId);
  const out: Partial<Record<EditableField, string>> = {};
  for (const f of EDITABLE_FIELDS) {
    const { rule, param } = EDITABLE[f];
    const v = rules.find((r) => r.type === rule)?.params[param];
    if (v !== undefined) out[f] = v;
  }
  return out;
}

export type UpdateResult = { ok: true; changed: EditableField[] } | { ok: false; errors: string[] };

export function updateRules(userId: string, input: Record<string, string | undefined>): UpdateResult {
  if (seedRules(userId).length === 0) return { ok: false, errors: ['Usuario desconocido.'] };
  // Los campos vacíos no cambian nada
  const filled = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined && v.trim() !== ''));
  const parsed = RulesEditSchema.safeParse(filled);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${labelOf(i.path[0])}: ${i.message}`) };

  const current = currentValues(userId);
  // El formulario manda todos los campos llenos: solo cuenta lo que de verdad cambió
  const changes = Object.fromEntries(
    Object.entries(parsed.data as Partial<Record<EditableField, string>>).filter(
      ([f, v]) => v !== undefined && current[f as EditableField] !== v,
    ),
  ) as Partial<Record<EditableField, string>>;
  const merged = { ...current, ...changes };
  const errors = crossCheck(merged);
  if (errors.length > 0) return { ok: false, errors };

  const o = overrides();
  const changed: EditableField[] = [];
  const entries: RuleChange[] = [];
  for (const f of EDITABLE_FIELDS) {
    const value = changes[f];
    if (value === undefined) continue;
    const { rule, param } = EDITABLE[f];
    entries.push({ field: f, from: current[f] ?? '', to: value });
    o[rule] = { ...o[rule], [param]: value };
    changed.push(f);
  }
  if (entries.length > 0) record(entries);
  return { ok: true, changed };
}

// Vuelve todo al seed (Reiniciar del panel, vía resetOrchestrator)
export function resetRules(): void {
  globalForRules.rulesOverrides = {};
  globalForRules.rulesActive = {};
  globalForRules.rulesHistory = [];
}

// --- Historial de cambios y deshacer ---------------------------------------------------------------
// Cada vez que se guardan reglas (desde /reglas o el chat) queda un registro: qué cambió, de qué valor
// a cuál y a qué hora de la demo. Así nada cambia a escondidas, y el último cambio se puede deshacer.

export type RuleChange = { field: EditableField; from: string; to: string };
// kind "undo": el registro de un Deshacer (sus cambios ya van al revés: de lo deshecho a lo anterior).
// undone: este cambio ya se deshizo; se sigue mostrando, pero Deshacer ya no lo toma.
export type RuleChangeSet = { at: string; changes: RuleChange[]; kind?: 'undo'; undone?: boolean };

export const HISTORY_LIMIT = 20;

function history(): RuleChangeSet[] {
  globalForRules.rulesHistory ??= [];
  return globalForRules.rulesHistory;
}

function record(changes: RuleChange[], kind?: 'undo'): void {
  const entry: RuleChangeSet = { at: nowIso(), changes, ...(kind ? { kind } : {}) };
  globalForRules.rulesHistory = [entry, ...history()].slice(0, HISTORY_LIMIT);
}

/** Los cambios guardados, el más reciente primero (incluye los Deshacer). */
export function rulesHistory(userId: string): RuleChangeSet[] {
  return seedRules(userId).length === 0 ? [] : structuredClone(history());
}

// El cambio que Deshacer tomaría: el más reciente que es un cambio (no un Deshacer) y no se deshizo.
// Todo lo que está encima de él son Deshacer o cambios ya deshechos, así que deshacerlo no pisa nada.
function undoTarget(): number {
  return history().findIndex((s) => s.kind !== 'undo' && !s.undone);
}

/** ¿Hay un cambio para deshacer? */
export function canUndo(userId: string): boolean {
  return seedRules(userId).length > 0 && undoTarget() >= 0;
}

export type UndoResult = { ok: true; undone: RuleChange[] } | { ok: false; error: string };

/**
 * Deshace el último cambio guardado: cada campo vuelve al valor que tenía antes. El cambio queda marcado
 * como deshecho y el Deshacer queda registrado arriba, así se ve qué pasó. Deshacer otra vez toma el
 * cambio anterior.
 */
export function undoLastChange(userId: string): UndoResult {
  if (seedRules(userId).length === 0) return { ok: false, error: 'Usuario desconocido.' };
  const i = undoTarget();
  if (i < 0) return { ok: false, error: 'No hay cambios para deshacer.' };
  const target = history()[i];
  const o = overrides();
  const reverted: RuleChange[] = [];
  for (const { field, from, to } of target.changes) {
    if (from === '') continue; // no había valor antes: no se inventa uno
    const { rule, param } = EDITABLE[field];
    o[rule] = { ...o[rule], [param]: from };
    reverted.push({ field, from: to, to: from });
  }
  globalForRules.rulesHistory = history().map((s, j) => (j === i ? { ...s, undone: true } : s));
  if (reverted.length > 0) record(reverted, 'undo');
  return { ok: true, undone: target.changes };
}

// Al cargar: solo registros bien formados de campos que existen
function sanitizeHistory(data: unknown): RuleChangeSet[] {
  if (!Array.isArray(data)) return [];
  const isText = (v: unknown): v is string => typeof v === 'string' && v.length <= 40;
  const out: RuleChangeSet[] = [];
  for (const item of data.slice(0, HISTORY_LIMIT)) {
    const { at, changes, kind, undone } = (item ?? {}) as { at?: unknown; changes?: unknown; kind?: unknown; undone?: unknown };
    if (!isText(at) || Number.isNaN(Date.parse(at)) || !Array.isArray(changes) || changes.length === 0) continue;
    if (kind !== undefined && kind !== 'undo') continue;
    const ok = changes.every((c) => {
      const { field, from, to } = (c ?? {}) as Record<string, unknown>;
      return typeof field === 'string' && (EDITABLE_FIELDS as string[]).includes(field) && isText(from) && isText(to);
    });
    if (!ok) continue;
    out.push({
      at,
      changes: (changes as RuleChange[]).map(({ field, from, to }) => ({ field, from, to })),
      ...(kind === 'undo' ? { kind: 'undo' as const } : {}),
      ...(undone === true ? { undone: true } : {}),
    });
  }
  return out;
}

registerDemoPart('rulesHistory', {
  dump: () => structuredClone(history()),
  load: (data) => {
    globalForRules.rulesHistory = sanitizeHistory(data);
  },
});

function labelOf(key: PropertyKey | undefined): string {
  return typeof key === 'string' && key in EDITABLE ? EDITABLE[key as EditableField].label : 'Dato';
}

// Solo se aceptan parámetros de campos editables al cargar: un estado viejo o raro no mete reglas nuevas
function sanitize(data: unknown): Overrides {
  const out: Overrides = {};
  if (!data || typeof data !== 'object') return out;
  const fieldOf = new Map(EDITABLE_FIELDS.map((f) => [`${EDITABLE[f].rule}.${EDITABLE[f].param}`, f]));
  for (const [rule, params] of Object.entries(data as Record<string, unknown>)) {
    if (!params || typeof params !== 'object') continue;
    for (const [param, value] of Object.entries(params as Record<string, unknown>)) {
      const field = fieldOf.get(`${rule}.${param}`);
      if (!field || typeof value !== 'string') continue;
      // Mismo formato que al guardar: un valor mal formado se descarta y queda el del seed
      const parsed = RulesEditSchema.shape[field].safeParse(value);
      if (!parsed.success || parsed.data !== value) continue;
      const r = rule as RuleType;
      out[r] = { ...out[r], [param]: value };
    }
  }
  return out;
}

registerDemoPart('rules', {
  dump: () => structuredClone(overrides()),
  load: (data) => {
    globalForRules.rulesOverrides = sanitize(data);
  },
});

// Configuración del vigía que sale de las reglas activas (horas quieto del saldo ocioso y hora del lote
// de redondeo). Si la regla está apagada (D15) o no existe, el vigía usa su valor por defecto.
export function watcherConfigFromRules(userId: string): { idleHours?: string; batchAt?: string } {
  const rules = getRules(userId).filter((r) => r.active);
  return {
    idleHours: rules.find((r) => r.type === 'idle_balance')?.params.idleHours,
    batchAt: rules.find((r) => r.type === 'round_up')?.params.batchAt,
  };
}

// Qué reglas prendió o apagó Francisco. Al cargar solo se aceptan reglas de TOGGLEABLE con true o false.
registerDemoPart('rulesActive', {
  dump: () => structuredClone(activeOverrides()),
  load: (data) => {
    const out: Partial<Record<RuleType, boolean>> = {};
    if (data && typeof data === 'object') {
      for (const [type, value] of Object.entries(data as Record<string, unknown>)) {
        if (TOGGLEABLE.includes(type as RuleType) && typeof value === 'boolean') out[type as RuleType] = value;
      }
    }
    globalForRules.rulesActive = out;
  },
});
