// Un Francisco por sesión (D16): cada navegador recibe un identificador al azar en la cookie
// `demo_session`. lib/db/demo-state lo usa para guardar la demo de esa sesión en su propia fila, así dos
// personas no comparten chat, propuestas ni Reiniciar. WhatsApp y el MCP no pasan por aquí: usan la
// fila de siempre ("francisco"), que es la de quien graba.
import { NextResponse, type NextRequest } from 'next/server';
import { DEMO_SESSION_COOKIE, isDemoSessionId, RECORDING_SESSION } from '@/lib/db/demo-session';

export function middleware(req: NextRequest) {
  // ?modo=grabacion: este navegador maneja el Francisco de WhatsApp. ?modo=propia: vuelve a un Francisco propio.
  const modo = req.nextUrl.searchParams.get('modo');
  const current = req.cookies.get(DEMO_SESSION_COOKIE)?.value;
  const wanted =
    modo === 'grabacion' ? RECORDING_SESSION : modo === 'propia' && current === RECORDING_SESSION ? undefined : current;
  if (isDemoSessionId(wanted) && wanted === current) return NextResponse.next();

  const id = isDemoSessionId(wanted) ? wanted : crypto.randomUUID();
  // La petición actual también la lleva, para que la primera página ya use la sesión nueva
  const headers = new Headers(req.headers);
  const cookieHeader = req.headers.get('cookie');
  const others = (cookieHeader ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c && !c.startsWith(`${DEMO_SESSION_COOKIE}=`));
  headers.set('cookie', [...others, `${DEMO_SESSION_COOKIE}=${id}`].join('; '));

  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(DEMO_SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // una semana: alcanza para el hackathon y el Demo Day
  });
  return res;
}

export const config = {
  // Todo menos archivos estáticos, el webhook de WhatsApp y el MCP público
  matcher: ['/((?!_next/|favicon\\.ico|api/whatsapp|api/belo-mcp).*)'],
};
