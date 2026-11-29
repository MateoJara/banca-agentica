// Foto de una factura desde el chat web (cámara o galería). Recibe la imagen como formulario
// (campo "photo"), revisa por sus bytes que de verdad sea una imagen y que no pase del tamaño, y la lee
// el agente dentro de withDemoState (D11). La foto no se guarda: solo viaja a la IA para leerla.
import { NextResponse } from 'next/server';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInvoicePhoto } from '@/lib/channels/photo-inbound';
import { withDemoState } from '@/lib/db/demo-state';
import { checkPhoto, MAX_PHOTO_BYTES } from '@/lib/invoices/photo';

// Leer una foto con la IA tarda más que una respuesta de texto (Vercel corta a los 10 s por defecto)
export const maxDuration = 30;

const ERRORES = {
  empty: 'No llegó ninguna foto. Elige o toma una foto de la factura.',
  too_small: 'La foto está vacía o dañada. Intenta con otra.',
  too_big: 'La foto pesa demasiado (máximo 4 MB). Tómala de nuevo o elige una más liviana.',
  not_image: 'Ese archivo no es una foto. Usa una imagen JPG, PNG, WebP o HEIC.',
} as const;

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  // Antes de leer el cuerpo: si ya dice que pesa de más, no se carga en memoria
  const length = Number(req.headers.get('content-length') ?? '0');
  if (length > MAX_PHOTO_BYTES + 64 * 1024) return json({ error: ERRORES.too_big }, 413);

  const form = await req.formData().catch(() => null);
  const file = form?.get('photo');
  if (!file || typeof file === 'string') return json({ error: ERRORES.empty }, 400);
  if (file.size > MAX_PHOTO_BYTES) return json({ error: ERRORES.too_big }, 413);

  const checked = checkPhoto(new Uint8Array(await file.arrayBuffer()));
  if (!checked.ok) {
    const status = checked.reason === 'too_big' ? 413 : checked.reason === 'not_image' ? 415 : 400;
    return json({ error: ERRORES[checked.reason] }, status);
  }

  try {
    const result = await withDemoState(() => processInvoicePhoto(FRANCISCO_ID, checked.photo));
    return json(result);
  } catch (err) {
    console.error('[api/chat/foto]', err);
    return json({ error: 'No pude leer la foto ahora. Intenta de nuevo o pega el texto de la factura.' }, 500);
  }
}
