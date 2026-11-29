'use client';
// Prepara la foto de una factura antes de enviarla: si es grande, la achica en el navegador para que suba
// rápido por datos móviles y quepa en el límite del servidor, sin perder legibilidad (el lado mayor queda en
// 3.072 px). Si el navegador no puede abrirla (por ejemplo una foto HEIC en Chrome), se envía tal cual
// mientras quepa: la IA también lee HEIC.
import { MAX_PHOTO_BYTES } from '@/lib/invoices/photo-shared';

// Un tiquete largo fotografiado sobre la mesa ocupa una franja angosta de la foto: con 3.072 px su letra
// todavía se lee. Si el archivo queda pesado, se intenta con tamaños menores.
export const MAX_SIDE = 3072;
export const FALLBACK_SIDES = [3072, 2560, 2048] as const;
// Por debajo de esto y sin pasarse de tamaño, se envía la original (no se pierde calidad sin necesidad)
export const KEEP_ORIGINAL_BYTES = 1_500_000;
export const JPEG_QUALITY = 0.85;
// Margen bajo el máximo del servidor, por los bytes del formulario
export const UPLOAD_TARGET_BYTES = MAX_PHOTO_BYTES - 256 * 1024;

/** Tamaño que cabe en un cuadrado de `max` sin deformar ni agrandar. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export class PhotoTooBig extends Error {
  constructor() {
    super('La foto pesa demasiado (máximo 4 MB). Tómala de nuevo o elige una más liviana.');
  }
}

/** ¿El archivo parece una imagen? (algunos celulares no ponen el tipo; ahí decide el servidor por los bytes) */
export function looksLikeImage(file: Pick<File, 'type' | 'name'>): boolean {
  return file.type.startsWith('image/') || (file.type === '' && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name));
}

export async function prepareInvoicePhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (file.size <= MAX_PHOTO_BYTES) return file;
    throw new PhotoTooBig();
  }
  if (fitWithin(bitmap.width, bitmap.height).width === bitmap.width && file.size <= KEEP_ORIGINAL_BYTES) {
    bitmap.close();
    return file;
  }
  try {
    for (const side of FALLBACK_SIDES) {
      const size = fitWithin(bitmap.width, bitmap.height, side);
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      // Fondo blanco: un PNG con transparencia se vuelve JPEG legible
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, size.width, size.height);
      ctx.drawImage(bitmap, 0, 0, size.width, size.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
      if (blob && blob.size <= UPLOAD_TARGET_BYTES) return blob;
    }
  } finally {
    bitmap.close();
  }
  if (file.size <= MAX_PHOTO_BYTES) return file;
  throw new PhotoTooBig();
}
