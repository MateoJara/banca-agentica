'use client';
// Chat web (H-30): respaldo de WhatsApp con la misma conversación. Habla con /api/chat.
import { useEffect, useRef, useState, type FormEvent } from 'react';

type Msg = { from: 'laura' | 'agente'; text: string };
type ServerMsg = Msg & { id: number };

const BIENVENIDA: Msg = {
  from: 'agente',
  text: 'Hola, Laura. Escribe *saldo*, *menú* o *ayuda* para empezar.',
};

/** Muestra *negrita* como en WhatsApp, sin interpretar HTML. */
function WhatsText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
        part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
          <strong key={i}>{part.slice(1, -1)}</strong>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export default function ChatPage() {
  const [msgs, setMsgs] = useState<Msg[]>([BIENVENIDA]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs]);

  // La conversación vive en el servidor (issue #16): al abrir o recargar se trae completa, y cada 3 s
  // llega lo nuevo (avisos del agente y lo que Laura escriba por WhatsApp). Si el panel se reinicia,
  // el chat vuelve a empezar.
  const lastIdRef = useRef(0);
  const seenRef = useRef(new Set<number>()); // ids que este chat ya pintó al enviar
  const sendingRef = useRef(false);

  useEffect(() => {
    let stopped = false;
    async function poll() {
      if (sendingRef.current) return; // la respuesta del envío llega por su lado
      try {
        const res = await fetch(`/api/chat?after=${lastIdRef.current}`, { cache: 'no-store' });
        const data = (await res.json()) as { messages: ServerMsg[]; latest: number };
        if (stopped || sendingRef.current) return;
        if (data.latest < lastIdRef.current) {
          // Reiniciar en el panel: la conversación del servidor volvió a cero
          lastIdRef.current = 0;
          seenRef.current.clear();
          setMsgs([BIENVENIDA]);
          return;
        }
        if (data.messages.length === 0) return;
        lastIdRef.current = data.messages[data.messages.length - 1].id;
        const fresh = data.messages.filter((x) => !seenRef.current.has(x.id));
        setMsgs((m) => [...m, ...fresh.map((x) => ({ from: x.from, text: x.text }))]);
      } catch {
        // Sin conexión: se intenta en la siguiente vuelta
      }
    }
    void poll();
    const timer = setInterval(poll, 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    setMsgs((m) => [...m, { from: 'laura', text: t }]);
    setText('');
    setSending(true);
    sendingRef.current = true;
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: t }),
      });
      const data = (await res.json()) as { reply?: string; error?: string; ids?: number[] };
      // Lo que ya se pintó aquí no se repite cuando llegue por la consulta periódica
      for (const id of data.ids ?? []) seenRef.current.add(id);
      setMsgs((m) => [...m, { from: 'agente', text: data.reply ?? data.error ?? 'Algo salió mal.' }]);
    } catch {
      setMsgs((m) => [...m, { from: 'agente', text: 'No hay conexión. Intenta de nuevo.' }]);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <main className="mx-auto flex h-dvh max-w-md flex-col font-sans">
      <header className="border-b p-4">
        <h1 className="text-lg font-semibold">Agente de ahorro</h1>
        <p className="text-xs opacity-60">Chat web · misma conversación que WhatsApp</p>
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
        {msgs.map((m, i) => (
          <div
            key={i}
            className={
              'max-w-[85%] whitespace-pre-line rounded-lg px-3 py-2 text-sm ' +
              (m.from === 'laura'
                ? 'ml-auto bg-emerald-600 text-white'
                : 'mr-auto bg-black/5 dark:bg-white/10')
            }
          >
            <WhatsText text={m.text} />
          </div>
        ))}
        {sending && <div className="mr-auto text-xs opacity-60">Escribiendo…</div>}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="flex gap-2 border-t p-3">
        <label htmlFor="msg" className="sr-only">
          Mensaje
        </label>
        <input
          id="msg"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escribe un mensaje"
          autoComplete="off"
          maxLength={500}
          className="flex-1 rounded border bg-transparent px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Enviar
        </button>
      </form>
    </main>
  );
}
