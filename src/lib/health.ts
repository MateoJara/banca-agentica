// Diagnóstico de la app (/api/salud, P2): si mañana algo falla durante la evaluación, dice en un segundo
// qué está mal sin entrar a Vercel. Solo dice sí o no: nunca muestra una llave, un número ni un error
// interno. Tampoco dice si una ruta está protegida o no (eso le serviría a un atacante, no a nosotros).
import { llmFromEnv } from '@/lib/agent/llm';
import { metaConfigFromEnv } from '@/lib/channels/whatsapp-cloud';
import { twilioConfigFromEnv } from '@/lib/channels/whatsapp-sender';

type Env = Record<string, string | undefined>;

export type DbStatus = 'ok' | 'error' | 'sin configurar';

export type HealthReport = {
  ok: boolean; // false solo si algo configurado no responde
  version: string; // commit desplegado (7 letras) o "local"
  baseDeDatos: DbStatus;
  ia: 'configurada' | 'sin configurar';
  whatsapp: 'meta' | 'twilio' | 'sin configurar';
  belo: 'simulado' | 'simulado por MCP';
  unFranciscoPorSesion: boolean;
};

export function healthReport(env: Env, db: DbStatus): HealthReport {
  const whatsapp =
    env.WHATSAPP_PROVIDER === 'meta'
      ? metaConfigFromEnv(env)
        ? 'meta'
        : 'sin configurar'
      : twilioConfigFromEnv(env)
        ? 'twilio'
        : 'sin configurar';
  return {
    ok: db !== 'error',
    version: env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || 'local',
    baseDeDatos: db,
    ia: llmFromEnv(env) ? 'configurada' : 'sin configurar',
    whatsapp,
    belo: env.BELO_MODE === 'mcp' ? 'simulado por MCP' : 'simulado',
    // Igual que demo-state: sin Supabase (local) siempre hay un Francisco por sesión
    unFranciscoPorSesion: db === 'sin configurar' || env.DEMO_PER_SESSION === '1',
  };
}

/** Una consulta mínima a la tabla del estado de la demo, con plazo. Nunca lanza. */
export async function checkDb(
  query: (() => PromiseLike<{ error: unknown }>) | null,
  timeoutMs = 3000,
): Promise<DbStatus> {
  if (!query) return 'sin configurar';
  try {
    const timeout = new Promise<{ error: unknown }>((resolve) => setTimeout(() => resolve({ error: 'timeout' }), timeoutMs));
    const { error } = await Promise.race([Promise.resolve(query()), timeout]);
    return error ? 'error' : 'ok';
  } catch {
    return 'error';
  }
}
