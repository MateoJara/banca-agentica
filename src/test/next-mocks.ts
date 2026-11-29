// Ayudas para probar acciones del servidor y rutas de Next sin levantar Next.
// redirect() de Next lanza una excepción especial; en las pruebas se reemplaza por una que lleva la URL
// (ver vi.mock en cada archivo), y `destino` la devuelve para comparar a dónde mandó la acción.
export class Redirected extends Error {
  constructor(public readonly url: string) {
    super(`REDIRECT ${url}`);
  }
}

/** Corre una acción y devuelve la URL a la que redirigió (o lanza si no redirigió). */
export async function destino(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (e) {
    if (e instanceof Redirected) return e.url;
    throw e;
  }
  throw new Error('La acción no redirigió');
}

/** FormData desde un objeto plano. */
export function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}
