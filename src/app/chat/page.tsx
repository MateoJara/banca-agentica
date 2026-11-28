'use client';
// Chat web (H-30): respaldo de WhatsApp con la misma conversación. Habla con /api/chat.
import { useEffect, useRef, useState, type FormEvent } from 'react';

type Msg = { from: 'laura' | 'agente'; text: string };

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

  async function send(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t || sending) return;
    setMsgs((m) => [...m, { from: 'laura', text: t }]);
    setText('');
    setSending(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: t }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      setMsgs((m) => [...m, { from: 'agente', text: data.reply ?? data.error ?? 'Algo salió mal.' }]);
    } catch {
      setMsgs((m) => [...m, { from: 'agente', text: 'No hay conexión. Intenta de nuevo.' }]);
    } finally {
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
