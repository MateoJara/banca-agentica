'use client';
// Chat web (H-30): respaldo de WhatsApp con la misma conversación. Habla con /api/chat.
// Estilo de Mockups estilo/chat_asistente_*. El texto es el mismo que sale por WhatsApp: aquí solo se
// dibuja mejor (listas, link de aprobación como tarjeta, hora), sin cambiar lo que dice el agente.
import Link from 'next/link';
import { BelitaAvatar } from '@/components/BelitaAvatar';
import { Icon } from '@/components/icons';
import type { ChatCard } from '@/lib/agent/cards';
import { Actions, CardView } from './ChatCards';
import { runDemoStep, type DemoStep } from './demo-actions';
import { DemoGuideAside, DemoGuideInline } from './DemoGuide';
import { isMultiline, MAX_PASTE_CHARS, newServerMessages, openCardIndex, splitAgentText, splitBold } from './chat-logic';
import { canSpeak, RATES, speak, stopSpeaking, useDictation } from './voice';
import { looksLikeImage, prepareInvoicePhoto } from './photo-resize';
import { FOTO_RECIBIDA } from '@/lib/invoices/photo-shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';

// imageUrl: vista previa local de la foto que Francisco mandó (solo en este navegador; la foto no se guarda)
type Msg = { from: 'francisco' | 'agente'; text: string; at?: string; error?: boolean; card?: ChatCard; imageUrl?: string };
type ServerMsg = Msg & { id: number };

const BIENVENIDA: Msg = {
  from: 'agente',
  text: 'Hola, Francisco. Escribe *saldo*, *menú* o *ayuda* para empezar.',
};

// Sugerencias: cada una envía su texto tal cual, como si Francisco lo escribiera
const CHIPS = [
  'Saldo',
  '¿Cómo está el dólar?',
  'Quiero ahorrar más',
  'Quiero ahorrar para un viaje de 2 millones',
  'Cambia 100 dólares a pesos',
  '¿En qué he gastado?',
  '¿Qué pagos tengo?',
  'Resumen',
  '¿Me alcanza para unos tenis de 280 mil?',
  'Por qué',
] as const;

const hora = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' });
/** Muestra *negrita* como en WhatsApp, sin interpretar HTML. */
function WhatsText({ text }: { text: string }) {
  return (
    <>
      {splitBold(text).map((part, i) =>
        part.bold ? <strong key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>,
      )}
    </>
  );
}

/** Texto del agente: las líneas "• …" salen como lista y el link de /aprobar como tarjeta con botón. */
function AgentBody({ text }: { text: string }) {
  return (
    <>
      {splitAgentText(text).map((b) =>
        b.kind === 'link' ? (
          <a
            key={b.key}
            href={b.href}
            className="my-2 flex items-center gap-3 rounded-xl border bg-belo-canvas p-3 no-underline"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-belo-violet text-white">
              <Icon name="lock" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-belo-violet-text">Aprobar operación en Belo →</span>
              <span className="block truncate text-xs text-belo-muted">{b.href}</span>
            </span>
          </a>
        ) : b.bullet ? (
          <p key={b.key} className="flex gap-2">
            <span className="text-belo-violet-text">•</span>
            <span>
              <WhatsText text={b.text} />
            </span>
          </p>
        ) : (
          <p key={b.key}>
            <WhatsText text={b.text} />
          </p>
        ),
      )}
    </>
  );
}

export function ChatClient() {
  const [msgs, setMsgs] = useState<Msg[]>([BIENVENIDA]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [stepBusy, setStepBusy] = useState(false); // un paso del recorrido guiado en curso
  const [photoMenu, setPhotoMenu] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [dragging, setDragging] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  // Pasos de la demo en el celular: abiertos solo si al cargar la conversación está vacía
  const [guideOpen, setGuideOpen] = useState(true);
  const firstPollRef = useRef(true);
  const [readAloud, setReadAloud] = useState(false);
  const [canRead, setCanRead] = useState(false);
  const [rate, setRate] = useState<number>(1);
  const dictation = useDictation(setText);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Baja al último mensaje moviendo solo la lista: scrollIntoView movía también la página entera
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: msgs.length > 2 ? 'smooth' : 'auto' });
  }, [msgs, sending, stepBusy]);

  // Lectura en voz alta (opcional): solo lo que llega después de activarla, y se corta al apagarla
  useEffect(() => {
    setCanRead(canSpeak());
    try {
      const saved = Number(localStorage.getItem('voz-velocidad'));
      if ((RATES as readonly number[]).includes(saved)) setRate(saved);
    } catch {
      // Sin almacenamiento (ventana privada): queda la velocidad normal
    }
  }, []);
  function nextRate() {
    const next = RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length];
    setRate(next);
    try {
      localStorage.setItem('voz-velocidad', String(next));
    } catch {
      // se usa solo en esta pestaña
    }
  }
  const spokenRef = useRef(0);
  useEffect(() => {
    if (!readAloud) {
      stopSpeaking();
      spokenRef.current = msgs.length;
      return;
    }
    for (const m of msgs.slice(spokenRef.current)) if (m.from === 'agente' && !m.error) speak(m.text, rate);
    spokenRef.current = msgs.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cambiar la velocidad no debe releer mensajes
  }, [msgs, readAloud]);
  useEffect(() => stopSpeaking, []);

  // La conversación vive en el servidor (issue #16): al abrir o recargar se trae completa, y cada 3 s
  // llega lo nuevo (avisos del agente y lo que Francisco escriba por WhatsApp). Si el panel se reinicia,
  // el chat vuelve a empezar.
  const lastIdRef = useRef(0);
  const seenRef = useRef(new Set<number>()); // ids que este chat ya pintó al enviar
  const sendingRef = useRef(false);
  const pollingRef = useRef(false);
  const pollRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let stopped = false;
    async function poll() {
      if (sendingRef.current) return; // la respuesta del envío llega por su lado
      // Una consulta a la vez: si una tarda más de 3 s (Supabase lento), la siguiente no sale con el mismo
      // "after" y no se pintan dos veces los mismos mensajes
      if (pollingRef.current) return;
      pollingRef.current = true;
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
        if (firstPollRef.current) {
          firstPollRef.current = false;
          if (data.messages.length > 0) setGuideOpen(false);
        }
        if (data.messages.length === 0) return;
        const fresh = newServerMessages(data.messages, lastIdRef.current, seenRef.current);
        lastIdRef.current = Math.max(lastIdRef.current, data.messages[data.messages.length - 1].id);
        for (const x of fresh) seenRef.current.add(x.id);
        if (fresh.length > 0) setMsgs((m) => [...m, ...fresh.map((x) => ({ from: x.from, text: x.text, at: x.at, card: x.card }))]);
      } catch {
        // Sin conexión: se intenta en la siguiente vuelta
      } finally {
        pollingRef.current = false;
      }
    }
    pollRef.current = poll;
    void poll();
    const timer = setInterval(poll, 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  // D33: vaciar la conversación con el botón. Pregunta antes; no toca la plata ni las propuestas.
  async function clearChat() {
    if (!window.confirm('¿Vaciar la conversación con Belita? En la demo publicada la conversación es compartida: se vacía para todos. La plata, las reglas y las propuestas siguen igual.')) return;
    try {
      const res = await fetch('/api/chat', { method: 'DELETE' });
      if (!res.ok) throw new Error(String(res.status));
      lastIdRef.current = 0;
      seenRef.current.clear();
      setMsgs([BIENVENIDA]);
    } catch {
      setMsgs((m) => [...m, { from: 'agente', text: 'No pude vaciar el chat. Intenta de nuevo.', at: new Date().toISOString(), error: true }]);
    }
  }

  async function sendText(raw: string) {
    const t = raw.trim();
    if (!t || sending) return;
    dictation.stop();
    stopSpeaking();
    setMsgs((m) => [...m, { from: 'francisco', text: t, at: new Date().toISOString() }]);
    setText('');
    setSending(true);
    sendingRef.current = true;
    const reply = (text: string, error = false, card?: ChatCard) =>
      setMsgs((m) => [...m, { from: 'agente', text, at: new Date().toISOString(), error, card }]);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: t }),
      });
      const data = (await res.json()) as { reply?: string; error?: string; ids?: number[]; card?: ChatCard };
      // Lo que ya se pintó aquí no se repite cuando llegue por la consulta periódica
      for (const id of data.ids ?? []) seenRef.current.add(id);
      if (data.reply) reply(data.reply, false, data.card);
      else reply(data.error ?? 'Algo salió mal.', true);
    } catch {
      reply('No hay conexión. Intenta de nuevo.', true);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  // El menú de la foto se cierra con Escape o al tocar fuera de él
  const photoMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!photoMenu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPhotoMenu(false);
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (photoMenuRef.current?.contains(target)) return;
      if ((target as HTMLElement).closest?.('[aria-label="Mandar una factura (foto o PDF)"]')) return;
      setPhotoMenu(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [photoMenu]);

  // Foto de una factura (cámara, galería, pegar o arrastrar): se achica en el navegador, se muestra en la
  // conversación y la lee el agente en /api/chat/foto. Escribir el texto de la factura sigue funcionando igual.
  async function sendPhoto(file: File | undefined) {
    setPhotoMenu(false);
    if (!file || sending) return;
    const reply = (text: string, error = false, card?: ChatCard) =>
      setMsgs((m) => [...m, { from: 'agente', text, at: new Date().toISOString(), error, card }]);
    if (!looksLikeImage(file)) {
      reply('Ese archivo no es una foto. Usa una imagen JPG, PNG, WebP o HEIC de la factura.', true);
      return;
    }
    dictation.stop();
    stopSpeaking();
    setSending(true);
    setReadingPhoto(true);
    sendingRef.current = true;
    try {
      const blob = await prepareInvoicePhoto(file);
      const imageUrl = URL.createObjectURL(blob);
      setMsgs((m) => [...m, { from: 'francisco', text: FOTO_RECIBIDA, at: new Date().toISOString(), imageUrl }]);
      const body = new FormData();
      body.set('photo', blob, file.name || 'factura.jpg');
      const res = await fetch('/api/chat/foto', { method: 'POST', body });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string; ids?: number[]; card?: ChatCard };
      for (const id of data.ids ?? []) seenRef.current.add(id);
      if (data.reply) reply(data.reply, false, data.card);
      else reply(data.error ?? 'No pude leer la foto. Intenta de nuevo.', true);
    } catch (err) {
      reply(err instanceof Error && err.message.startsWith('La foto') ? err.message : 'No hay conexión. Intenta de nuevo.', true);
    } finally {
      sendingRef.current = false;
      setSending(false);
      setReadingPhoto(false);
      if (cameraRef.current) cameraRef.current.value = '';
      if (galleryRef.current) galleryRef.current.value = '';
    }
  }

  // Factura en PDF o foto: va al mismo flujo que por WhatsApp o correo (la IA la lee y pasa por los guardianes)
  async function sendFile(file: File | undefined) {
    if (!file || sending) return;
    dictation.stop();
    stopSpeaking();
    setMsgs((m) => [...m, { from: 'francisco', text: `[archivo: ${file.name}]`, at: new Date().toISOString() }]);
    setSending(true);
    sendingRef.current = true;
    const reply = (text: string, error = false, card?: ChatCard) =>
      setMsgs((m) => [...m, { from: 'agente', text, at: new Date().toISOString(), error, card }]);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/chat', { method: 'POST', body: form });
      const data = (await res.json()) as { reply?: string; error?: string; ids?: number[]; card?: ChatCard };
      for (const id of data.ids ?? []) seenRef.current.add(id);
      if (data.reply) reply(data.reply, false, data.card);
      else reply(data.error ?? 'Algo salió mal.', true);
    } catch {
      reply('No hay conexión. Intenta de nuevo.', true);
    } finally {
      sendingRef.current = false;
      setSending(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  // Los botones de una propuesta solo se ven en la última tarjeta que espera respuesta y mientras
  // Francisco no haya escrito nada después
  const openCard = openCardIndex(msgs);

  // Paso del recorrido guiado: corre en el servidor y luego se trae la conversación de una vez, sin
  // esperar la siguiente vuelta de la consulta. Devuelve el error para mostrarlo junto al botón.
  async function runStep(step: DemoStep): Promise<string | null> {
    stopSpeaking();
    setStepBusy(step !== 'reiniciar');
    try {
      const res = await runDemoStep(step);
      await pollRef.current();
      return res.ok ? null : res.error;
    } catch {
      return 'No hay conexión. Intenta de nuevo.';
    } finally {
      setStepBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void sendText(text);
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-5">
      <section
        className={`belo-card relative flex h-[calc(100dvh-6rem)] min-h-[420px] flex-col overflow-hidden !rounded-[1.25rem] sm:h-[calc(100dvh-12rem)] sm:min-h-[540px] sm:!rounded-3xl ${dragging ? 'ring-2 ring-belo-violet' : ''}`}
        onDragOver={(e) => {
          if ([...e.dataTransfer.items].some((it) => it.kind === 'file')) {
            e.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void sendPhoto(e.dataTransfer.files[0]);
        }}
      >
        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-belo-ink/0 backdrop-blur-[2px]">
            <p className="rounded-2xl border border-belo-violet bg-belo-card px-5 py-3 text-sm font-semibold">
              Suelta aquí la foto de la factura
            </p>
          </div>
        )}
        <header className="flex items-center gap-3 border-b px-4 py-3 sm:px-5 sm:py-4">
          <span className="relative size-10 shrink-0 sm:size-11">
            <BelitaAvatar size={44} className="size-10 sm:size-11" />
            <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-belo-card bg-belo-mint" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-base font-bold tracking-tight text-belo-ink">
              <span className="truncate">Belita · tu agente de ahorro</span>
              <span className="belo-chip belo-chip-mint hidden sm:inline-flex">En línea</span>
            </h1>
            <p className="truncate text-xs text-belo-muted">
              <span className="text-belo-mint-ink sm:hidden">En línea · </span>Misma conversación que WhatsApp
              <span className="hidden sm:inline"> · Belo simulado</span>
            </p>
          </div>
          {canRead && readAloud && (
            <button
              type="button"
              onClick={nextRate}
              aria-label={`Velocidad de la voz: ${rate}×. Pulsa para cambiarla`}
              title="Velocidad de la voz"
              className="h-9 shrink-0 rounded-full border px-2.5 font-mono text-xs font-bold text-belo-violet-text hover:border-belo-violet"
            >
              {rate}×
            </button>
          )}
          {canRead && (
            <button
              type="button"
              onClick={() => setReadAloud((v) => !v)}
              aria-pressed={readAloud}
              aria-label={readAloud ? 'Dejar de leer en voz alta' : 'Leer las respuestas en voz alta'}
              title={readAloud ? 'Leyendo en voz alta' : 'Leer las respuestas en voz alta'}
              className={`grid size-9 shrink-0 place-items-center rounded-full border ${readAloud ? 'border-belo-violet bg-belo-violet text-white' : 'text-belo-muted hover:border-belo-violet'}`}
            >
              <Icon name={readAloud ? 'speaker' : 'speakerOff'} size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => void clearChat()}
            aria-label="Vaciar el chat"
            title="Vaciar el chat (no toca tu plata)"
            className="grid size-9 shrink-0 place-items-center rounded-full border text-belo-muted hover:border-belo-error hover:text-belo-error"
          >
            <Icon name="trash" size={16} />
          </button>
          <Link
            href="/panel"
            aria-label="Volver al panel"
            className="belo-btn belo-btn-ghost size-9 shrink-0 !p-0 sm:size-auto sm:!px-3 sm:!py-1.5"
          >
            <Icon name="back" size={16} /> <span className="hidden sm:inline">Panel</span>
          </Link>
        </header>

        <div
          ref={listRef}
          className="flex-1 space-y-3 overflow-y-auto overscroll-contain bg-belo-canvas px-3 py-4 sm:px-4"
          aria-live="polite"
        >
          <p className="mx-auto w-fit rounded-full border bg-belo-card px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-belo-muted">
            Hoy
          </p>
          {msgs.map((m, i) =>
            m.from === 'francisco' ? (
              <div key={i} className="belo-pop flex flex-col items-end gap-1">
                {m.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no pasa por next/image
                  <img
                    src={m.imageUrl}
                    alt="Foto de la factura que mandaste"
                    className="max-h-56 max-w-[70%] rounded-2xl rounded-br-md border border-belo-violet/40 object-contain"
                  />
                )}
                <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-belo-violet px-4 py-2 text-sm font-medium text-white">
                  {m.text}
                </p>
                {m.at && <span className="text-[11px] text-belo-muted">{hora.format(new Date(m.at))}</span>}
              </div>
            ) : (
              <div key={i} className="belo-pop flex items-end gap-2">
                {m.error ? (
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-belo-error text-white">
                    <Icon name="chat" />
                  </span>
                ) : (
                  <BelitaAvatar size={28} />
                )}
                <div className="flex max-w-[85%] flex-col gap-1">
                  {m.card ? (
                    <CardView card={m.card} open={i === openCard} onSend={(t) => void sendText(t)} />
                  ) : (
                    <div
                      className={`space-y-1 rounded-2xl rounded-bl-md border bg-belo-card px-4 py-3 text-sm leading-6 ${m.error ? 'border-belo-error/40 text-belo-error' : ''}`}
                    >
                      <AgentBody text={m.text} />
                      {i === openCard && <Actions onSend={(t) => void sendText(t)} />}
                    </div>
                  )}
                  {m.at && <span className="text-[11px] text-belo-muted">{hora.format(new Date(m.at))}</span>}
                </div>
              </div>
            ),
          )}
          {(sending || stepBusy) && (
            <div className="belo-pop flex items-end gap-2" role="status">
              <BelitaAvatar size={28} />
              <span className="belo-typing flex items-center gap-1 rounded-2xl rounded-bl-md border bg-belo-card px-4 py-3.5">
                <span className="size-2 rounded-full bg-belo-violet" />
                <span className="size-2 rounded-full bg-belo-violet" />
                <span className="size-2 rounded-full bg-belo-violet" />
                <span className="sr-only">{readingPhoto ? 'Leyendo tu factura…' : 'El agente está escribiendo…'}</span>
              </span>
              {readingPhoto && <span className="text-xs text-belo-muted">Leyendo tu factura…</span>}
            </div>
          )}
        </div>

        <div className="border-t bg-belo-card">
          <DemoGuideInline onRun={runStep} open={guideOpen} setOpen={setGuideOpen} />
          <div
            className="belo-noscroll flex gap-2 overflow-x-auto px-3 pt-3 sm:px-4"
            role="group"
            aria-label="Sugerencias"
          >
            {CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={sending}
                onClick={() => void sendText(c)}
                className="shrink-0 rounded-full border bg-belo-canvas px-3 py-1.5 text-xs font-semibold text-belo-ink hover:border-belo-violet disabled:opacity-50"
              >
                {c}
              </button>
            ))}
          </div>
          {(dictation.error || dictation.listening) && (
            <p role="status" className={`px-5 pt-2 text-xs ${dictation.error ? 'text-belo-error' : 'text-belo-muted'}`}>
              {dictation.error ?? 'Escuchando… cuando termines, revisa el texto y pulsa Enviar.'}
            </p>
          )}
          <form onSubmit={onSubmit} className="relative flex items-center gap-2 p-3 sm:p-4">
            <label htmlFor="msg" className="sr-only">
              Mensaje
            </label>
            {/* Factura en foto (cámara o galería, por /api/chat/foto) o en PDF (por /api/chat, flujo del equipo #20) */}
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              aria-hidden
              tabIndex={-1}
              onChange={(e) => void sendPhoto(e.target.files?.[0])}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-hidden
              tabIndex={-1}
              onChange={(e) => void sendPhoto(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={sending}
              onClick={() => setPhotoMenu((v) => !v)}
              aria-expanded={photoMenu}
              aria-haspopup="menu"
              aria-label="Mandar una factura (foto o PDF)"
              title="Mandar una factura (foto o PDF)"
              className="grid size-10 shrink-0 place-items-center rounded-full border bg-belo-canvas text-belo-violet-text hover:border-belo-violet disabled:opacity-50"
            >
              <Icon name="camera" size={18} />
            </button>
            {photoMenu && (
              <div
                ref={photoMenuRef}
                role="menu"
                aria-label="Factura en foto o PDF"
                className="belo-pop absolute bottom-full left-3 z-20 mb-2 w-64 overflow-hidden rounded-2xl border bg-belo-card p-1 shadow-xl shadow-black/40 sm:left-4"
              >
                <p className="px-3 pb-1 pt-2 text-xs text-belo-muted">Lee una cuenta de cobro desde una foto o un PDF</p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => cameraRef.current?.click()}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-belo-violet-soft"
                >
                  <Icon name="camera" size={17} className="text-belo-violet-text" /> Tomar foto
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => galleryRef.current?.click()}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-belo-violet-soft"
                >
                  <Icon name="image" size={17} className="text-belo-violet-text" /> Elegir de la galería
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPhotoMenu(false);
                    fileRef.current?.click();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-belo-violet-soft"
                >
                  <Icon name="receipt" size={17} className="text-belo-violet-text" /> Subir un PDF
                </button>
                <p className="px-3 pb-2 pt-1 text-[11px] text-belo-muted">También puedes pegar o arrastrar la imagen aquí.</p>
              </div>
            )}
            {dictation.supported && (
              <button
                type="button"
                onClick={() => (dictation.listening ? dictation.stop() : dictation.start(text))}
                aria-pressed={dictation.listening}
                aria-label={dictation.listening ? 'Dejar de escuchar' : 'Hablar en vez de escribir'}
                title={dictation.listening ? 'Escuchando… pulsa para parar' : 'Hablar en vez de escribir'}
                className={`grid size-10 shrink-0 place-items-center rounded-full border transition ${
                  dictation.listening
                    ? 'animate-pulse border-belo-error bg-belo-error text-white'
                    : 'bg-belo-canvas text-belo-violet-text hover:border-belo-violet'
                }`}
              >
                <Icon name="mic" size={18} />
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf"
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
              onChange={(e) => void sendFile(e.target.files?.[0])}
            />
            <input
              ref={inputRef}
              id="msg"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={(e) => {
                const img = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
                if (img) {
                  e.preventDefault();
                  void sendPhoto(img);
                  return;
                }
                // Un campo de una línea borra los saltos de línea al pegar ("Cuenta de cobroConexión…") y la
                // factura ya no se reconoce. El texto de varias líneas se manda tal cual, como la foto pegada.
                const pasted = e.clipboardData.getData('text/plain');
                if (isMultiline(pasted)) {
                  e.preventDefault();
                  void sendText([text.trim(), pasted].filter(Boolean).join('\n').slice(0, MAX_PASTE_CHARS));
                }
              }}
              placeholder={dictation.listening ? 'Escuchando… habla ahora' : 'Escribe un mensaje o comando…'}
              autoComplete="off"
              maxLength={500}
              enterKeyHint="send"
              // text-base en el celular: con letra de 14 px el iPhone hace zoom al tocar el campo
              className="min-w-0 flex-1 rounded-full border-[1.5px] border-belo-line bg-belo-canvas px-4 py-2.5 text-base outline-none focus:border-belo-violet focus:ring-4 focus:ring-belo-violet/20 sm:text-sm"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Enviar"
              className="belo-btn belo-btn-primary size-11 shrink-0 !p-0 sm:size-auto sm:!px-5 sm:!py-2.5"
            >
              <span className="hidden sm:inline">Enviar</span>
              <Icon name="send" />
            </button>
          </form>
        </div>
      </section>
      <DemoGuideAside onRun={runStep} />
    </div>
  );
}
