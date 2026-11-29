'use server';
// "Borrar mis datos" (/privacidad, Ley 1581): borra la conversación, los cambios de reglas, las propuestas
// y las operaciones de TU sesión; tu Francisco vuelve al inicio. Nunca toca la fila compartida de WhatsApp.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { resetDemo } from '@/app/panel/demo';
import { getDb } from '@/lib/db/client';
import { DEMO_SESSION_COOKIE } from '@/lib/db/demo-session';
import { withDemoState } from '@/lib/db/demo-state';
import { checkOwnSession } from '@/lib/privacy/my-data';

export async function deleteMyDataAction(): Promise<void> {
  const session = (await cookies()).get(DEMO_SESSION_COOKIE)?.value;
  const check = checkOwnSession(session, process.env, getDb() !== null);
  if (!check.ok) redirect(`/privacidad?error=${encodeURIComponent(check.reason)}#tus-datos`);
  await withDemoState(resetDemo);
  redirect('/privacidad?borrado=1#tus-datos');
}
