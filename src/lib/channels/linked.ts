// El número y el correo de Francisco (los únicos que dan órdenes). El personaje se llamaba Laura: mientras
// Vercel tenga las variables viejas (LAURA_PHONE, LAURA_EMAIL), se siguen leyendo para no apagar WhatsApp.
// Al renombrarlas en Vercel a FRANCISCO_PHONE y FRANCISCO_EMAIL, este respaldo se puede quitar.
type Env = Record<string, string | undefined>;

export function linkedPhone(env: Env = process.env): string | undefined {
  return env.FRANCISCO_PHONE || env.LAURA_PHONE || undefined;
}

export function linkedEmail(env: Env = process.env): string | undefined {
  return env.FRANCISCO_EMAIL || env.LAURA_EMAIL || undefined;
}
