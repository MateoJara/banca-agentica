// Preparación de la foto en el navegador (la parte que no necesita un navegador).
import { describe, expect, it } from 'vitest';
import { MAX_PHOTO_BYTES as SERVER_MAX } from '@/lib/invoices/photo';
import { MAX_PHOTO_BYTES as SHARED_MAX } from '@/lib/invoices/photo-shared';
import { fitWithin, looksLikeImage, MAX_SIDE } from './photo-resize';

describe('fitWithin', () => {
  it('achica el lado mayor a 2.000 px sin deformar', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: 2000 });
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
