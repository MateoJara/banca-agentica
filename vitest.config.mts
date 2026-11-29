import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    // Las pruebas nunca tocan el Supabase real, aunque .env.local tenga las llaves: sin esto, las que
    // usan withDemoState leían y escribían la demo de producción (y fallaban en local, no en el CI)
    env: { SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', DEMO_PER_SESSION: '' },
  },
});
