'use client';
// Bienvenida de 4 tarjetas (ver onboarding-logic.ts). Sale sola la primera vez en cualquier página, se
// salta con un toque y se vuelve a abrir con "¿Cómo funciona?". Cada tarjeta es una animación corta con
// los números de Francisco y una frase; al final lleva a probar la demo en el chat.
// Se recuerda en el navegador (localStorage): si el navegador no deja guardar, simplemente vuelve a salir.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Icon, type IconName } from './icons';
import { clampSlide, ONBOARDING_KEY, ONBOARDING_OPEN_EVENT, shouldAutoOpen, SLIDES, type SlideKey } from './onboarding-logic';

function readSeen(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // Sin almacenamiento (ventana privada): no pasa nada, solo vuelve a salir la próxima vez
  }
}

// Entrada escalonada: cada pieza aparece un poco después de la anterior
const pop = (ms: number) => ({ animation: `belo-pop 420ms var(--ease-out) ${ms}ms backwards` });
const grow = (ms: number) => ({ animation: `belo-grow 700ms var(--ease-out) ${ms}ms backwards` });

function Bar({ label, value, pct, color, delay }: { label: string; value: string; pct: number; color: string; delay: number }) {
  return (
    <div className="space-y-1" style={pop(delay)}>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-belo-body">{label}</span>
        <span className="font-mono text-belo-ink">{value}</span>
      </div>
      <div className="h-2.5 rounded-full bg-white/5">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color, ...grow(delay + 120) }} />
      </div>
    </div>
  );
}

function Notice({ icon, title, text, delay, tone }: { icon: IconName; title: string; text: string; delay: number; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-belo-night p-3" style={pop(delay)}>
      <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
        <Icon name={icon} size={17} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-belo-ink">{title}</span>
        <span className="block text-xs text-belo-faint">{text}</span>
      </span>
    </div>
  );
}

function Bubble({ me, children, delay, mono }: { me?: boolean; children: ReactNode; delay: number; mono?: boolean }) {
  return (
    <div
      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${me ? 'self-end bg-belo-violet text-white' : 'self-start bg-belo-night text-belo-ink'} ${mono ? 'font-mono text-xs leading-relaxed' : ''}`}
      style={pop(delay)}
    >
      {children}
    </div>
  );
}

/** La animación de cada tarjeta, con los números de la demo (pago de USD 1.800, dólar a $4.000). */
function Visual({ k }: { k: SlideKey }) {
  if (k === 'reparte') {
    return (
      <div className="space-y-3">
        <div className="flex justify-center" style={pop(0)}>
          <span className="belo-chip belo-chip-mint !text-sm">+ USD 1.800 de tu cliente</span>
        </div>
        <Bar label="Impuestos · 15%" value="USD 270" pct={15} color="#f5a524" delay={250} />
        <Bar label="Ahorro · 20%" value="USD 360" pct={20} color="#a98bff" delay={400} />
        <Bar label="Lo del mes, a pesos" value="$3.000.000" pct={42} color="#00ffa3" delay={550} />
        <Bar label="Libre en dólares" value="USD 420" pct={23} color="#999999" delay={700} />
      </div>
    );
  }
  if (k === 'avisa') {
    return (
      <div className="space-y-2.5">
        <Notice icon="trend" title="El dólar está alto" text="3% sobre el promedio del mes" delay={0} tone="bg-belo-mint-soft text-belo-mint" />
        <Notice icon="bell" title="Mañana vence el internet" text="¿Lo pago por belotag?" delay={350} tone="bg-belo-violet-soft text-belo-violet-text" />
        <Notice icon="receipt" title="Tu quincena en un mensaje" text="El 15 y el último día del mes" delay={700} tone="bg-white/10 text-belo-ink" />
      </div>
    );
  }
  if (k === 'control') {
    return (
      <div className="flex flex-col gap-3">
        <Bubble delay={0}>Te llegó tu pago. ¿Lo reparto así?</Bubble>
        <Bubble me delay={350}>sí, adelante</Bubble>
        <div className="mt-1 rounded-2xl border border-white/10 bg-belo-night p-3" style={pop(700)}>
          <span className="belo-label block text-center text-[10px] text-belo-faint">Código de Belo</span>
          <div className="mt-2 flex justify-center gap-1.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="grid size-8 place-items-center rounded-lg border border-white/15 font-mono text-belo-ink" style={pop(850 + i * 110)}>
                •
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-belo-mint" style={pop(1600)}>
            <Icon name="check" size={16} /> Aprobado en Belo
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap justify-center gap-1.5">
        {['Ahorro 20%', 'Impuestos 15%', 'Tope $8M al día'].map((c, i) => (
          <span key={c} className="belo-chip belo-chip-dark" style={pop(i * 120)}>
            {c}
          </span>
        ))}
      </div>
      <Bubble me delay={450}>por qué</Bubble>
      <Bubble mono delay={800}>
        USD 1.800 − 15% − 20% − libres
        <br />= USD 750 × $4.000 = <span className="text-belo-mint">$3.000.000</span>
      </Bubble>
    </div>
  );
}

/** Botón para volver a ver la bienvenida (va en la barra de arriba). */
export function OnboardingButton({ className = '' }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(ONBOARDING_OPEN_EVENT))}
      aria-label="¿Cómo funciona?"
      title="¿Cómo funciona?"
      className={`grid size-9 place-items-center rounded-full border border-white/10 text-sm font-bold text-white/80 hover:text-white ${className}`}
    >
      ?
    </button>
  );
}

export function Onboarding() {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);

  // Al cargar: ¿primera vez aquí? (se decide en el navegador, así no choca con lo que pinta el servidor)
  useEffect(() => {
    if (shouldAutoOpen(path, window.location.search, readSeen())) {
      setI(0);
      setOpen(true);
    }
    const reopen = () => {
      setI(0);
      setOpen(true);
    };
    window.addEventListener(ONBOARDING_OPEN_EVENT, reopen);
    return () => window.removeEventListener(ONBOARDING_OPEN_EVENT, reopen);
    // Solo al montar: cambiar de página no la vuelve a abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = useCallback(() => {
    markSeen();
    setOpen(false);
  }, []);

  const go = useCallback((to: number) => setI(clampSlide(to, SLIDES.length)), []);
  const last = i === SLIDES.length - 1;

  function tryDemo() {
    close();
    if (path !== '/chat') router.push('/chat');
  }

  // Teclado: flechas para moverse, Esc para cerrar. Mientras está abierta, la página de atrás no se mueve.
  useEffect(() => {
    if (!open) return;
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') go(i + 1);
      else if (e.key === 'ArrowLeft') go(i - 1);
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, i, close, go]);

  if (!open) return null;
  const slide = SLIDES[i];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={close}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bienvenida-titulo"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => (startX.current = e.clientX)}
        onPointerUp={(e) => {
          // Deslizar con el dedo (o el mouse) cambia de tarjeta
          if (startX.current === null) return;
          const dx = e.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1));
        }}
        className="belo-card relative w-full max-w-sm touch-pan-y select-none !rounded-[1.75rem] p-5 shadow-2xl shadow-belo-violet/30 outline-none sm:p-6"
        style={{ animation: 'belo-pop 300ms var(--ease-out)' }}
      >
        <button
          type="button"
          onClick={close}
          className="absolute right-4 top-4 rounded-full px-2 py-1 text-xs text-belo-faint hover:text-belo-ink"
        >
          Saltar
        </button>

        {/* key: al cambiar de tarjeta la animación vuelve a empezar */}
        <div key={slide.key}>
          <span className="belo-label text-[10px] text-belo-violet-text" style={pop(0)}>
            {i + 1} de {SLIDES.length} · {slide.eyebrow}
          </span>
          <div className="mt-4 min-h-[13.5rem]">
            <Visual k={slide.key} />
          </div>
          <h2 id="bienvenida-titulo" className="mt-5 text-xl font-bold leading-tight tracking-tight text-belo-ink" style={pop(150)}>
            {slide.title}
          </h2>
          <p className="mt-1.5 text-sm text-belo-body" style={pop(220)}>
            {slide.text}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="flex gap-1.5" role="tablist" aria-label="Tarjetas">
            {SLIDES.map((s, n) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={n === i}
                aria-label={`Tarjeta ${n + 1}: ${s.eyebrow}`}
                onClick={() => go(n)}
                className={`h-2 rounded-full transition-all ${n === i ? 'w-6 bg-belo-violet' : 'w-2 bg-white/20 hover:bg-white/40'}`}
              />
            ))}
          </div>
          {last ? (
            <button type="button" onClick={tryDemo} className="belo-btn belo-btn-mint !py-2">
              Probar la demo <Icon name="forward" size={15} />
            </button>
          ) : (
            <button type="button" onClick={() => go(i + 1)} className="belo-btn belo-btn-primary !py-2">
              Siguiente <Icon name="forward" size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
