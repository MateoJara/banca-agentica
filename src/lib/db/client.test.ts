// Sin llaves de Supabase no hay cliente: la app corre en memoria (y las pruebas nunca tocan producción).
import { afterEach, describe, expect, it, vi } from 'vitest';

async function freshGetDb() {
  vi.resetModules(); // getDb guarda el resultado: cada caso necesita el módulo de cero
  return (await import('./client')).getDb;
}

afterEach(() => vi.unstubAllEnvs());

describe('getDb', () => {
  it('sin URL o sin llave devuelve null', async () => {
    for (const [url, key] of [['', ''], ['https://x.supabase.co', ''], ['', 'llave']]) {
      vi.stubEnv('SUPABASE_URL', url);
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', key);
      expect((await freshGetDb())()).toBeNull();
    }
  });
  it('con las dos crea un cliente y lo reutiliza', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://ejemplo.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'llave-de-prueba');
    const getDb = await freshGetDb();
    const db = getDb();
    expect(db).not.toBeNull();
    expect(getDb()).toBe(db);
  });
});
