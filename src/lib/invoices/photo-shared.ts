// Constantes de las fotos de facturas que comparten el servidor y el chat del navegador (sin dependencias
// de servidor, para que el chat las pueda importar).

// Lo que acepta Gemini y lo que mandan los celulares (el iPhone puede mandar HEIC)
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

// Vercel acepta cuerpos de hasta ~4,5 MB; el chat comprime antes de enviar, así que esto sobra
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

// Lo que queda en la conversación cuando Francisco manda una foto (la imagen no se guarda)
export const FOTO_RECIBIDA = '📷 Foto de una factura';
