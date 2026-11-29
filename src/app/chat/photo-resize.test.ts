// Preparación de la foto en el navegador (la parte que no necesita un navegador).
import { describe, expect, it } from 'vitest';
import { MAX_PHOTO_BYTES as SERVER_MAX } from '@/lib/invoices/photo';
import { MAX_PHOTO_BYTES as SHARED_MAX } from '@/lib/invoices/photo-shared';
import { FALLBACK_SIDES, fitWithin, looksLikeImage, MAX_SIDE, UPLOAD_TARGET_BYTES } from './photo-resize';

describe('fitWithin', () => {
  it('achica el lado mayor a 3.072 px sin deformar (el tiquete largo sigue legible)', () => {
    expect(fitWithin(5712, 4284)).toEqual({ width: 3072, height: 2304 });
    expect(fitWithin(4284, 5712)).toEqual({ width: 2304, height: 3072 });
    expect(fitWithin(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
  });
  it('nunca agranda una foto pequeña', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(MAX_SIDE, 10)).toEqual({ width: MAX_SIDE, height: 10 });
  });
});

describe('looksLikeImage', () => {
  it('acepta imágenes por tipo, o por extensión cuando el celular no manda el tipo', () => {
    expect(looksLikeImage({ type: 'image/jpeg', name: 'x' })).toBe(true);
    expect(looksLikeImage({ type: '', name: 'IMG_0001.HEIC' })).toBe(true);
    expect(looksLikeImage({ type: 'application/pdf', name: 'factura.pdf' })).toBe(false);
    expect(looksLikeImage({ type: '', name: 'factura.pdf' })).toBe(false);
  });
});

describe('límite de tamaño', () => {
  it('el chat y el servidor usan el mismo máximo', () => {
    expect(SHARED_MAX).toBe(SERVER_MAX);
  });
});

describe('intentos de tamaño', () => {
  it('empieza en el máximo, baja de a poco y siempre deja margen bajo el límite del servidor', () => {
    expect(FALLBACK_SIDES[0]).toBe(MAX_SIDE);
    expect([...FALLBACK_SIDES].sort((a, b) => b - a)).toEqual([...FALLBACK_SIDES]);
    expect(UPLOAD_TARGET_BYTES).toBeLessThan(SERVER_MAX);
  });
});
