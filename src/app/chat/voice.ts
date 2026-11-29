'use client';
// Voz en el chat web: dictar (Web Speech API del navegador) y leer las respuestas en voz alta
// (speechSynthesis). Es gratis, no usa servidor ni llaves, y escribir sigue funcionando igual.
// Dictar solo llena el campo de texto: nunca envía por su cuenta, porque un mensaje puede aprobar una
// propuesta y una mala transcripción no debe ejecutar nada. El código de /aprobar nunca pasa por aquí.
import { useCallback, useEffect, useRef, useState } from 'react';
import { cleanForSpeech, pickVoice, toSentences } from './speech-text';

// Los tipos de SpeechRecognition no vienen en lib.dom: solo lo que se usa
type RecognitionResult = { 0: { transcript: string }; isFinal: boolean };
type RecognitionEvent = { results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Une lo que ya estaba escrito con lo dictado, con un solo espacio entre los dos. */
export function joinDictation(base: string, transcript: string): string {
  const spoken = transcript.trim();
  if (!spoken) return base;
  const head = base.trimEnd();
  return head ? `${head} ${spoken}` : spoken;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'No tengo permiso para usar el micrófono. Actívalo en el navegador y vuelve a intentar.',
  'service-not-allowed': 'No tengo permiso para usar el micrófono. Actívalo en el navegador y vuelve a intentar.',
  'no-speech': 'No te escuché. Pulsa el micrófono y habla de nuevo.',
  'audio-capture': 'No encontré un micrófono.',
  network: 'No pude transcribir sin conexión. Escribe el mensaje.',
};

/** Dictado: `start(base)` escucha y llama a `onText` con base + lo dicho. `supported` es false en Firefox. */
export function useDictation(onText: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string>();
  const recRef = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  // Se decide después de montar para no desajustar el HTML del servidor
  useEffect(() => {
    setSupported(Boolean(recognitionCtor()));
    return () => recRef.current?.abort();
  }, []);

  const stop = useCallback(() => recRef.current?.stop(), []);

  const start = useCallback((base: string) => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    setError(undefined);
    const rec = new Ctor();
    rec.lang = 'es-CO';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      const said = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(' ');
      onTextRef.current(joinDictation(base, said));
    };
    rec.onerror = (e) => setError(ERRORS[e.error] ?? 'No pude usar el micrófono. Escribe el mensaje.');
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, []);

  return { supported, listening, error, start, stop };
}

export const RATES = [0.9, 1, 1.15] as const;

/** Lectura en voz alta de las respuestas del agente: mejor voz en español, cifras en palabras y por frases. */
export function speak(text: string, rate: number = 1): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const clean = cleanForSpeech(text);
  if (!clean) return;
  const voice = pickVoice(window.speechSynthesis.getVoices());
  for (const sentence of toSentences(clean)) {
    const u = new SpeechSynthesisUtterance(sentence);
    u.lang = voice?.lang ?? 'es-CO';
    if (voice) u.voice = voice;
    u.rate = rate;
    window.speechSynthesis.speak(u);
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
