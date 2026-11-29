// Chat web (H-30): mismo flujo que WhatsApp. Sin login: en la demo siempre habla Francisco.
// Todo corre dentro de withDemoState (issue #11): en Vercel cada petición puede caer en otra instancia.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getNotifier } from '@/lib/agent';
import { MAX_FILE_BYTES, type Attachment } from '@/lib/agent/invoice-file';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { CHAT_WINDOW_MS, clientKey, RateLimiter } from '@/lib/channels/rate-limit';
import { DEMO_SESSION_COOKIE } from '@/lib/db/demo-session';
import { withDemoState } from '@/lib/db/demo-state';
import { MAX_INVOICE_CHARS } from '@/lib/invoices/extract';

// Un mensaje normal llega hasta 500 caracteres; un texto pegado de varias líneas (una factura) hasta el
// largo máximo de una factura
const Body = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(MAX_INVOICE_CHARS)
    .refine((t) => t.length <= 500 || t.includes('\n')),
});

// Máximo 20 mensajes por minuto por navegador (o IP): frena scripts que gasten la cuota de la IA
const limiter = new RateLimiter();

// Conversación guardada (mensajes, respuestas y avisos del agente) que el chat consulta cada pocos
// segundos. `latest` es el último id del servidor: si es menor que el del chat, hubo un Reiniciar.
export async function GET(req: Request) {
  const after = Number(new URL(req.url).searchParams.get('after') ?? '0');
  try {
    const { messages, latest } = await withDemoState(async () => {
      const all = getNotifier().list(FRANCISCO_ID);
      return {
        messages: all.filter((m) => m.id > (Number.isFinite(after) ? after : 0)),
        latest: all.at(-1)?.id ?? 0,
      };
    });
    return NextResponse.json({ messages, latest }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[api/chat GET]', err);
    return NextResponse.json({ messages: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

// D33: botón "Vaciar chat". Borra solo la conversación (no la plata ni las propuestas); el chat web lo nota
// porque el último id baja, igual que con Reiniciar.
export async function DELETE(req: Request) {
  if (!limiter.take(clientKey(req, DEMO_SESSION_COOKIE))) {
    return NextResponse.json({ error: 'Vas muy rápido. Espera un momento.' }, { status: 429 });
  }
  try {
    await withDemoState(async () => getNotifier().clear(FRANCISCO_ID));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api/chat DELETE]', err);
    return NextResponse.json({ error: 'No pude vaciar el chat. Intenta de nuevo.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!limiter.take(clientKey(req, DEMO_SESSION_COOKIE))) {
    return NextResponse.json(
      { error: 'Vas muy rápido. Espera un momento y vuelve a escribir.' },
      { status: 429, headers: { 'Retry-After': String(CHAT_WINDOW_MS / 1000) } },
    );
  }
  // Factura en archivo (PDF o foto): formulario con `file`, igual que llega por WhatsApp o correo
  if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return postFile(req);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Falta el texto del mensaje.' }, { status: 400 });
  }
  return answer(parsed.data.text);
}

async function postFile(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'No llegó el archivo.' }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'El archivo pesa más de 4 MB. Manda uno más liviano.' }, { status: 413 });
  }
  const attachment: Attachment = {
    mimeType: file.type,
    filename: file.name,
    load: async () => new Uint8Array(await file.arrayBuffer()),
  };
  return answer(undefined, attachment);
}

async function answer(text: string | undefined, file?: Attachment) {
  try {
    const { reply, ids, card } = await withDemoState(() =>
      processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() }, undefined, file),
    );
    return NextResponse.json({ reply, ids, ...(card ? { card } : {}) });
  } catch (err) {
    console.error('[api/chat]', err);
    return NextResponse.json({ error: 'No pude responder ahora. Intenta de nuevo.' }, { status: 500 });
  }
}
