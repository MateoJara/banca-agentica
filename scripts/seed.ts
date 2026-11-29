// npm run seed: carga los datos de Francisco en Supabase (lee SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY de .env.local).
import { getDb } from '../src/lib/db/client';
import { seedFrancisco } from '../src/lib/db/seed';

async function main() {
  const db = getDb();
  if (!db) {
    console.log('Sin SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY: nada que cargar (la app usa el estado en memoria).');
    return;
  }
  await seedFrancisco(db);
  console.log('Francisco cargada en Supabase.');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
