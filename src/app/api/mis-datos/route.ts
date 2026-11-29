// "Descargar mis datos" (/privacidad, Ley 1581): un JSON con lo que la demo guarda de TU sesión.
// Solo con tu propio Francisco (cookie demo_session, D16); nunca la fila compartida de WhatsApp.
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { DEMO_SESSION_COOKIE } from '@/lib/db/demo-session';
import { withDemoState } from '@/lib/db/demo-state';
import { checkOwnSession, collectMyData } from '@/lib/privacy/my-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = (await cookies()).get(DEMO_SESSION_COOKIE)?.value;
  const check = checkOwnSession(session, process.env, getDb() !== null);
  if (!check.ok) return NextResponse.json({ error: check.reason }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  try {
    const data = await withDemoState(collectMyData);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="mis-datos-agente-de-ahorro.json"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[api/mis-datos]', err);
    return NextResponse.json({ error: 'No se pudieron leer tus datos. Intenta de nuevo.' }, { status: 503 });
  }
}
