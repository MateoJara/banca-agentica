// H-72 Comparador de perfiles: tres maneras de configurar las MISMAS reglas de main. Un perfil solo
// cambia parámetros de reglas que ya existen en el seed de Francisco; no hay lógica de plata nueva.
import type { Rule, RuleType } from '@/contratos';
import { franciscoSeed } from '@/lib/db/seed-data';

export type ProfileId = 'cuidadosa' | 'equilibrada' | 'ahorradora';

export type Profile = {
  id: ProfileId;
  name: string;
  idea: string; // una línea: para quién es
  changes: Partial<Record<RuleType, Record<string, string>>>; // sobre las reglas del seed
};

export const PROFILES: readonly Profile[] = [
  {
    id: 'cuidadosa',
    name: 'Cuidadosa',
    idea: 'Topes bajos y pocos cambios de moneda: prefiere que el agente la frene a que se equivoque.',
    changes: {
      income_split: { savePercent: '30', monthlyPesos: '2000000' },
      fx_alert: { minAboveAvgPercent: '8', convertPercent: '30' },
      daily_cap: { amount: '1500000' },
      monthly_cap: { amount: '6000000' },
    },
  },
  {
    id: 'equilibrada',
    name: 'Equilibrada',
    idea: 'Las reglas de Francisco tal como están hoy: es la historia del video.',
    changes: {},
  },
  {
    id: 'ahorradora',
    name: 'Ahorradora',
    idea: 'Aparta más en dólares, cambia menos a pesos y quiere enterarse apenas el dólar se mueva.',
    changes: {
      income_split: { savePercent: '40', monthlyPesos: '2500000' },
      fx_alert: { minAboveAvgPercent: '2', convertPercent: '30' },
    },
  },
];

// Las reglas del seed con los cambios del perfil. Solo se cambian parámetros que ya existen.
export function profileRules(profile: Profile): Rule[] {
  const seed = franciscoSeed();
  return seed.rules.map((r, i) => {
    const change = profile.changes[r.type];
    if (!change) return { ...r, id: `seed-rule-${i}` };
    for (const key of Object.keys(change)) {
      if (!(key in r.params)) throw new Error(`El perfil ${profile.name} cambia un parámetro que no existe: ${r.type}.${key}`);
    }
    return { ...r, id: `seed-rule-${i}`, params: { ...r.params, ...change } };
  });
}
