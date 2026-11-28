// LlmClient: única puerta hacia un modelo de lenguaje (D4). Solo recibe y devuelve texto:
// nunca tiene herramientas de dinero. LLM_PROVIDER=gemini | none (groq queda pendiente).
// Con `none`, o si falla o tarda más de 5 s, el agente sigue con regex y plantillas.

export interface LlmClient {
  /** Devuelve el texto del modelo. Lanza error si falla o se pasa del tiempo. */
  complete(input: { system: string; user: string; json?: boolean; timeoutMs?: number }): Promise<string>;
}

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

  async complete({ system, user, json, timeoutMs = LLM_TIMEOUT_MS }: Parameters<LlmClient['complete']>[0]) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const res = await this.fetchFn(url, {
      method: 'POST',
      // La llave va en un encabezado, nunca en la URL
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0, ...(json ? { responseMimeType: 'application/json' } : {}) },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Gemini respondió ${res.status}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) throw new Error('Gemini no devolvió texto');
    return text;
  }
}

/** El cliente según las variables de entorno, o null para trabajar solo con regex y plantillas. */
export function llmFromEnv(env: Record<string, string | undefined> = process.env): LlmClient | null {
  if (env.LLM_PROVIDER === 'gemini' && env.GEMINI_API_KEY) {
    return new GeminiClient(env.GEMINI_API_KEY, env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
  }
  return null;
}
