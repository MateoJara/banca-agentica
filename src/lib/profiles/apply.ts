// "Usar este perfil" (/perfiles, P2): los números de un perfil como campos del formulario de /reglas.
// Se guardan con updateRules, así que pasan la misma validación, quedan en el historial y se pueden
// deshacer. Solo campos editables: un perfil no prende ni apaga reglas.
import { EDITABLE, EDITABLE_FIELDS, type EditableField } from '@/lib/rules/edit';
import { PROFILES, profileRules, type Profile, type ProfileId } from './profiles';

/** Todos los campos editables con el valor que tienen en el perfil (lo que no cambia queda como el seed). */
export function profileFormValues(profile: Profile): Partial<Record<EditableField, string>> {
  const rules = profileRules(profile);
  const out: Partial<Record<EditableField, string>> = {};
  for (const f of EDITABLE_FIELDS) {
    const { rule, param } = EDITABLE[f];
    const v = rules.find((r) => r.type === rule)?.params[param];
    if (v !== undefined) out[f] = v;
  }
  return out;
}

export function findProfile(id: string): Profile | undefined {
  return PROFILES.find((p) => p.id === (id as ProfileId));
}
