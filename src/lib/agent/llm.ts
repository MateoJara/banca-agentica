// LlmClient: única puerta hacia un modelo de lenguaje (D4). Solo recibe y devuelve texto:
// nunca tiene herramientas de dinero. LLM_PROVIDER=gemini | none (groq queda pendiente).
// Con `none`, o si falla o tarda más de 5 s, el agente sigue con regex y plantillas.

/** Imagen para el modelo (fotos de facturas): tipo MIME y contenido en base64, sin el prefijo data:. */
export type LlmImage = { mimeType: string; data: string };

export interface LlmClient {
  /** Devuelve el texto del modelo. Lanza error si falla o se pasa del tiempo. */
  complete(input: { system: string; user: string; json?: boolean; timeoutMs?: number; image?: LlmImage; files?: LlmFile[] }): Promise<string>;
}

/** Archivo para que el modelo lo lea (PDF o imagen de una factura), en base64. */
export type LlmFile = { mimeType: string; data: string };

export const LLM_TIMEOUT_MS = 5000;
// Modelo fijo para que la demo no cambie sola; se puede cambiar con GEMINI_MODEL.
// Probado el 28 nov con la llave gratuita: los "flash" normales daban 429/503; los "lite" responden.
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export class GeminiClient implements LlmClient {
  constructor(
    private apiKey: string,
    private model = DEFAULT_GEMINI_MODEL,
    private fetchFn: typeof fetch = fetch,
  ) {}

  async complete({ system, user, json, timeoutMs = LLM_TIMEOUT_MS, image, files = [] }: Parameters<LlmClient['complete']>[0]) {
    // Archivos (PDF o foto del flujo #20) antes del texto, como recomienda Gemini para documentos; la foto de la
    // factura del chat web (D22) va después del texto. Las dos son inlineData en el mismo mensaje.
    const parts: Record<string, unknown>[] = [
      ...files.map((f) => ({ inlineData: { mimeType: f.mimeType, data: f.data } })),
      { text: user },
      ...(image ? [{ inlineData: { mimeType: image.mimeType, data: image.data } }] : []),
    ];
    // Un solo plazo para todo, reintentos incluidos
    const deadline = Date.now() + timeoutMs;
    let lastError: Error = new Error('Gemini no respondió');
    for (let attempt = 0; attempt < 3; attempt++) {
      const left = deadline - Date.now();
      if (left < 800) break;
      const res = await this.fetchFn(this.url(), {
        method: 'POST',
        // La llave va en un encabezado, nunca en la URL
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0,
            ...(json ? { responseMimeType: 'application/json' } : {}),
            // Sin "pensar" antes de responder: es lo que más demora a estos modelos y aquí no hace falta
            ...(GeminiClient.thinkingConfigOk ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
        }),
        signal: AbortSignal.timeout(left),
      });
      if (res.ok) {
        const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
        if (!text) throw new Error('Gemini no devolvió texto');
        return text;
      }
      lastError = new Error(`Gemini respondió ${res.status}`);
      // Si este modelo no acepta thinkingConfig, se recuerda y se repite sin él
      if (res.status === 400 && GeminiClient.thinkingConfigOk) {
        GeminiClient.thinkingConfigOk = false;
        continue;
      }
      // Saturado o con límite: un reintento corto si queda tiempo
      if (res.status === 503 || res.status === 429 || res.status === 500) {
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      throw lastError;
    }
    throw lastError;
  }

  private url(): string {
    return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
  }

  // Apagado por defecto: el modelo de la demo respondió 400 con thinkingConfig (29 nov). Se prende con
  // GEMINI_NO_THINKING=1 para modelos que lo acepten; si uno lo rechaza, se apaga solo y se repite sin él.
  static thinkingConfigOk = process.env.GEMINI_NO_THINKING === '1';
}

/** El cliente según las variables de entorno, o null para trabajar solo con regex y plantillas. */
export function llmFromEnv(env: Record<string, string | undefined> = process.env): LlmClient | null {
  if (env.LLM_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
    return new GeminiClient(env.GEMINI_API_KEY, env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
  }
  return null;
}
