'use server';
// "Usar este perfil": copia los números del perfil a las reglas de Francisco (su sesión, D16) y lleva a
// /reglas, donde ve el cambio en el historial y lo puede deshacer.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { findProfile, profileFormValues } from '@/lib/profiles/apply';
import { updateRules } from '@/lib/rules/store';

export async function applyProfileAction(profileId: string): Promise<void> {
  const profile = findProfile(profileId);
  if (!profile) redirect(`/perfiles?error=${encodeURIComponent('Ese perfil no existe.')}`);
  const result = await withDemoState(async () => updateRules(FRANCISCO_ID, profileFormValues(profile)));
  revalidatePath('/reglas');
  if (!result.ok) redirect(`/perfiles?error=${encodeURIComponent(result.errors.join(' '))}`);
  redirect(`/reglas?ok=${result.changed.length}&perfil=${profile.id}#cambiar`);
}
