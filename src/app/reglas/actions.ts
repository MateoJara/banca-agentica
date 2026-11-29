'use server';
// H-71 Guardar los cambios de reglas que Francisco hace en /reglas. Corre dentro de withDemoState para que
// se guarden en su sesión (D16). El redirect va afuera: lanza una excepción y adentro no se guardaría.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { EDITABLE_FIELDS } from '@/lib/rules/edit';
import { undoLastChange, updateRules } from '@/lib/rules/store';

export async function saveRulesAction(formData: FormData): Promise<void> {
  const input: Record<string, string> = {};
  for (const f of EDITABLE_FIELDS) {
    const v = formData.get(f);
    if (typeof v === 'string') input[f] = v;
  }
  const result = await withDemoState(async () => updateRules(FRANCISCO_ID, input));
  revalidatePath('/reglas');
  // Con error, lo escrito vuelve en la URL (escrito.<campo>) para que el formulario no lo pierda
  if (!result.ok) {
    const q = new URLSearchParams({ error: result.errors.join(' ') });
    for (const [f, v] of Object.entries(input)) q.set(`escrito.${f}`, v);
    redirect(`/reglas?${q.toString()}#cambiar`);
  }
  redirect(`/reglas?ok=${result.changed.length}#cambiar`);
}

// "Deshacer": el último cambio guardado vuelve a como estaba (también si vino del chat)
export async function undoRulesAction(): Promise<void> {
  const result = await withDemoState(async () => undoLastChange(FRANCISCO_ID));
  revalidatePath('/reglas');
  if (!result.ok) redirect(`/reglas?error=${encodeURIComponent(result.error)}#cambiar`);
  redirect('/reglas?deshecho=1#cambiar');
}
