// Límite de mensajes del chat web: que nadie gaste la cuota de la IA con un script. Ventana fija por
// minuto, contada en memoria. En Vercel cada instancia cuenta aparte, así que es un freno, no un muro;
// a mano nadie llega a 20 mensajes por minuto.
export const CHAT_LIMIT = 20;
export const CHAT_WINDOW_MS = 60_000;

type Bucket = { start: number; count: number };

export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(
    private readonly limit = CHAT_LIMIT,
    private readonly windowMs = CHAT_WINDOW_MS,
    private readonly now: () => number = Date.now,
  ) {}

  /** true si la petición entra; false si esta llave ya llegó al límite en la ventana actual. */
  take(key: string): boolean {
    const t = this.now();
    const b = this.buckets.get(key);
    if (!b || t - b.start >= this.windowMs) {
      // Limpia ventanas viejas para que el mapa no crezca sin fin
      if (this.buckets.size > 10_000) {
        for (const [k, v] of this.buckets) if (t - v.start >= this.windowMs) this.buckets.delete(k);
      }
      this.buckets.set(key, { start: t, count: 1 });
      return true;
    }
    if (b.count >= this.limit) return false;
    b.count++;
    return true;
  }
}

// Quién manda: la sesión de la demo (cookie) o, si no hay, la IP que reporta Vercel
export function clientKey(req: Request, cookieName: string): string {
  const cookie = req.headers.get('cookie') ?? '';
  const session = cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  if (session) return `s:${session}`;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return ip ? `ip:${ip}` : 'anon';
}
