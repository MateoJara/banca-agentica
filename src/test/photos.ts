// Fotos de prueba: solo los primeros bytes de cada formato, rellenados hasta el tamaño pedido.
// No son imágenes que se puedan abrir; sirven para probar cómo se reconoce cada tipo.
function pad(head: number[], size: number): Uint8Array {
  const b = new Uint8Array(size);
  b.set(head);
  return b;
}
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

export const fakeJpeg = (size = 2048) => pad([0xff, 0xd8, 0xff, 0xe0], size);
export const fakePng = (size = 2048) => pad([0x89, ...text('PNG'), 0x0d, 0x0a, 0x1a, 0x0a], size);
export const fakeWebp = (size = 2048) => pad([...text('RIFF'), 0, 0, 0, 0, ...text('WEBP')], size);
export const fakeHeic = (size = 2048) => pad([0, 0, 0, 24, ...text('ftypheic')], size);
export const fakePdf = (size = 2048) => pad(text('%PDF-1.7'), size);
