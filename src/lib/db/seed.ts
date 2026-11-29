// Borra y vuelve a cargar a Francisco en Supabase. Lo usan `npm run seed` y, más adelante, el botón Reiniciar del panel.
import type { SupabaseClient } from '@supabase/supabase-js';
import { franciscoSeed } from './seed-data';

function check(error: { message: string } | null, paso: string): void {
  if (error) throw new Error(`Seed falló en "${paso}": ${error.message}`);
}

export async function seedFrancisco(db: SupabaseClient): Promise<void> {
  const seed = franciscoSeed();
  const userId = seed.user.id;

  // Al borrar el usuario se borra en cascada todo lo suyo (reglas, sobres, propuestas, mensajes...)
  check((await db.from('users').delete().eq('id', userId)).error, 'borrar usuario');
  // demo_state ya no cuelga de users (migración 003, D16): su fila se borra aparte para que la demo
  // arranque con el seed nuevo. Las filas de otros navegadores ("s:<uuid>") no se tocan.
  check((await db.from('demo_state').delete().eq('user_id', userId)).error, 'borrar estado de la demo');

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
