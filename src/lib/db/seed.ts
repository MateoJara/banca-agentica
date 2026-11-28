// Borra y vuelve a cargar a Laura en Supabase. Lo usan `npm run seed` y, más adelante, el botón Reiniciar del panel.
import type { SupabaseClient } from '@supabase/supabase-js';
import { lauraSeed } from './seed-data';

function check(error: { message: string } | null, paso: string): void {
  if (error) throw new Error(`Seed falló en "${paso}": ${error.message}`);
}

export async function seedLaura(db: SupabaseClient): Promise<void> {
  const seed = lauraSeed();
  const userId = seed.user.id;

  // Al borrar el usuario se borra en cascada todo lo suyo (reglas, sobres, propuestas, mensajes...)
  check((await db.from('users').delete().eq('id', userId)).error, 'borrar usuario');

  check(
    (await db.from('users').insert({ ...seed.user, sim_now: seed.simNow })).error,
    'crear usuario',
  );
  check(
    (
      await db.from('rules').insert(
        seed.rules.map((r) => ({ user_id: r.userId, type: r.type, params: r.params, active: r.active })),
      )
    ).error,
    'reglas',
  );
  check(
    (await db.from('envelopes').insert(seed.envelopes.map((e) => ({ ...e, user_id: userId })))).error,
    'sobres',
  );
  check(
    (await db.from('mock_belo_state').insert({ user_id: userId, ...seed.mockBelo })).error,
    'estado del mock de Belo',
  );
}
