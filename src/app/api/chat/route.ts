// Chat web (H-30): mismo flujo que WhatsApp. Sin login: en la demo siempre habla Laura.
// Todo corre dentro de withDemoState (issue #11): en Vercel cada petición puede caer en otra instancia.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getNotifier } from '@/lib/agent';
import { LAURA_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { withDemoState } from '@/lib/db/demo-state';

const Body = z.object({ text: z.string().trim().min(1).max(500) });

// Avisos proactivos del agente (propuestas, resultados) que el chat consulta cada pocos segundos
export async function GET(req: Request) {
  const after = Number(new URL(req.url).searchParams.get('after') ?? '0');
  try {
    const messages = await withDemoState(async () =>
      getNotifier().list(LAURA_ID, Number.isFinite(after) ? after : 0),
    );
    return NextResponse.json({ messages }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[api/chat GET]', err);
    return NextResponse.json({ messages: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Falta el texto del mensaje.' }, { status: 400 });
  }
  try {
    const reply = await withDemoState(() =>
      processInbound({ channel: 'web', from: LAURA_ID, text: parsed.data.text, at: new Date().toISOString() }),
    );
    return NextResponse.json({ reply });
  } catch (err) {
    console.error('[api/chat]', err);
    return NextResponse.json({ error: 'No pude responder ahora. Intenta de nuevo.' }, { status: 500 });
  }
}
