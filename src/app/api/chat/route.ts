// Chat web (H-30): mismo router que WhatsApp. Sin login: en la demo siempre habla Laura.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getNotifier, replyTo } from '@/lib/agent';
import { LAURA_ID } from '@/lib/belo';

const Body = z.object({ text: z.string().trim().min(1).max(500) });

// Avisos proactivos del agente (propuestas, resultados) que el chat consulta cada pocos segundos
export async function GET(req: Request) {
  const after = Number(new URL(req.url).searchParams.get('after') ?? '0');
  const messages = getNotifier().list(LAURA_ID, Number.isFinite(after) ? after : 0);
  return NextResponse.json({ messages }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Falta el texto del mensaje.' }, { status: 400 });
  }
  try {
    const reply = await replyTo({
      channel: 'web',
      from: LAURA_ID,
      text: parsed.data.text,
      at: new Date().toISOString(),
    });
    return NextResponse.json({ reply });
  } catch (err) {
    console.error('[api/chat]', err);
    return NextResponse.json({ error: 'No pude responder ahora. Intenta de nuevo.' }, { status: 500 });
  }
}
