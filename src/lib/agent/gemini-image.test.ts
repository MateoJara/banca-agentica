// GeminiClient con imagen: la foto viaja como inlineData en el mismo mensaje, y sin imagen nada cambia.
import { describe, expect, it, vi } from 'vitest';
import { GeminiClient } from './llm';

function fetchOk(text = 'ok') {
  return vi.fn(async (_url: string, _init: RequestInit) =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 }),
  );
}
const sentParts = (f: ReturnType<typeof fetchOk>) => JSON.parse(String(f.mock.calls[0][1].body)).contents[0].parts;

describe('GeminiClient con imagen', () => {
  it('manda el texto y después la imagen como inlineData', async () => {
    const f = fetchOk('Total: $89.900');
    const client = new GeminiClient('llave', 'modelo', f as unknown as typeof fetch);
    const out = await client.complete({ system: 's', user: 'Transcribe esta factura.', image: { mimeType: 'image/jpeg', data: 'QUJD' } });
    expect(out).toBe('Total: $89.900');
    expect(sentParts(f)).toEqual([{ text: 'Transcribe esta factura.' }, { inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } }]);
  });
  it('sin imagen el mensaje es solo texto, como antes', async () => {
    const f = fetchOk();
    await new GeminiClient('llave', 'modelo', f as unknown as typeof fetch).complete({ system: 's', user: 'hola' });
    expect(sentParts(f)).toEqual([{ text: 'hola' }]);
  });
  it('la llave va en el encabezado, nunca en la URL', async () => {
    const f = fetchOk();
    await new GeminiClient('llave-secreta', 'modelo', f as unknown as typeof fetch).complete({
      system: 's',
      user: 'u',
      image: { mimeType: 'image/png', data: 'AA==' },
    });
    expect(f.mock.calls[0][0]).not.toContain('llave-secreta');
    expect((f.mock.calls[0][1].headers as Record<string, string>)['x-goog-api-key']).toBe('llave-secreta');
  });
});
