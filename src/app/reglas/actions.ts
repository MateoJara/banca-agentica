'use server';
// Guardar las reglas que Laura edita en /reglas. Corre dentro de withDemoState (D11) para que el
// chat, el vigía y /aprobar vean los valores nuevos aunque Vercel los atienda en otra instancia.
// El redirect va afuera: lanza una excepción y, si corriera adentro, el estado no se guardaría.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { RuleError, saveRules, type RuleChange } from '@/lib/rules/store';
import type { RuleType } from '@/contratos';

// "300.000", "$ 300000" → "300000". Lo que no sea un entero queda para que la validación lo rechace.
const money = (v: FormDataEntryValue | null) => String(v ?? '').replace(/[.\s$]/g, '');
const text = (v: FormDataEntryValue | null) => String(v ?? '').trim();

type Section = 'idle_balance' | 'round_up' | 'caps';

function changesFor(section: Section, f: FormData): { type: RuleType; change: RuleChange }[] {
  switch (section) {
    case 'idle_balance':
      return [
        {
          type: 'idle_balance',
          change: {
            params: { cushion: money(f.get('cushion')), idleHours: text(f.get('idleHours')), percent: text(f.get('percent')) },
            active: f.has('active'),
          },
        },
      ];
    case 'round_up':
      return [
        {
          type: 'round_up',
          change: { params: { multiple: money(f.get('multiple')), batchAt: text(f.get('batchAt')) }, active: f.has('active') },
        },
      ];
    case 'caps':
      return [
        { type: 'daily_cap', change: { params: { amount: money(f.get('daily')) } } },
        { type: 'monthly_cap', change: { params: { amount: money(f.get('monthly')) } } },
      ];
  }
}

export async function saveRulesAction(formData: FormData): Promise<void> {
  const section = text(formData.get('section')) as Section;
  if (section !== 'idle_balance' && section !== 'round_up' && section !== 'caps') redirect('/reglas');

  let error: string | undefined;
  try {
    await withDemoState(async () => {
      saveRules(LAURA_ID, changesFor(section, formData));
    });
  } catch (e) {
    error = e instanceof RuleError ? e.message : 'No se pudo guardar. Intenta de nuevo.';
  }
  revalidatePath('/reglas');
  revalidatePath('/panel');
  redirect(error ? `/reglas?error=${encodeURIComponent(error)}&rule=${section}` : `/reglas?ok=${section}`);
}
