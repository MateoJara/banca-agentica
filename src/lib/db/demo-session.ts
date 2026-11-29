// Identificador de sesión de la demo (D16). Sin dependencias del servidor: lo usa también el middleware.
export const DEMO_SESSION_COOKIE = 'demo_session';

// La fila de siempre: WhatsApp, el MCP público, `npm run seed`, las pruebas y quien graba
export const DEFAULT_DEMO_KEY = 'francisco';

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Modo grabación: el navegador usa la fila "francisco", la misma de WhatsApp, para que el panel mueva la
// Francisco que le escribe al teléfono. Se activa con /panel?modo=grabacion y se sale con ?modo=propia.
export const RECORDING_SESSION = 'francisco';

export function isDemoSessionId(value: string | undefined): value is string {
  return typeof value === 'string' && (value === RECORDING_SESSION || SESSION_ID.test(value));
}

/** Fila de demo_state para una sesión: "s:<uuid>", o "francisco" en modo grabación. */
export function demoKeyFor(sessionId: string): string {
  return sessionId === RECORDING_SESSION ? DEFAULT_DEMO_KEY : `s:${sessionId.toLowerCase()}`;
}
