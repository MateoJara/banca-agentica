'use client';
// Recorrido guiado para el jurado: los cuatro momentos del guion con un botón cada uno, sin ir al panel.
// Los botones solo llaman a runDemoStep (demo-actions.ts); la respuesta del agente llega a la conversación.
// En escritorio va al lado del chat; en el celular, plegable encima del campo de texto.
import { useState } from 'react';
import { Icon } from '@/components/icons';
import type { DemoStep } from './demo-actions';

type Paso = { step: DemoStep; title: string; hint: string };

const PASOS: Paso[] = [
  { step: 'pago', title: 'Llega el pago de USD 1.800', hint: 'Responde "sí, adelante" y aprueba en el link.' },
  { step: 'dolar-alto', title: 'El dólar sube a $4.200', hint: 'Llega la alerta; responde "dale".' },
  { step: 'dia-siguiente', title: 'Pasa un día', hint: 'Llega el recordatorio del internet.' },
];

export type RunStep = (step: DemoStep) => Promise<string | null>;

function Numero({ n, busy }: { n: number; busy: boolean }) {
  return (
    <span
      className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${busy ? 'animate-pulse bg-belo-violet/60 text-white' : 'bg-belo-violet text-white'}`}
      aria-hidden
    >
      {n}
    </span>
  );
}

/** Lista de pasos. `compact` es la versión del celular: menos aire y sin la explicación larga. */
function Pasos({ onRun, compact, onDone }: { onRun: RunStep; compact?: boolean; onDone?: () => void }) {
  const [busy, setBusy] = useState<DemoStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  async function run(step: DemoStep) {
    setBusy(step);
    setError(null);
    const err = await onRun(step);
    setBusy(null);
    if (err) setError(err);
    else onDone?.();
  }

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <ol className={compact ? 'grid gap-2' : 'space-y-2.5'}>
        {PASOS.map((p, i) => (
          <li key={p.step}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void run(p.step)}
              className={`flex w-full items-start gap-3 rounded-2xl border bg-belo-card text-left transition hover:border-belo-violet disabled:opacity-60 ${compact ? 'p-2.5' : 'p-3'}`}
            >
              <Numero n={i + 1} busy={busy === p.step} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-belo-ink">
                  {busy === p.step ? 'Un momento…' : p.title}
                </span>
                <span className="block text-xs text-belo-muted">{p.hint}</span>
              </span>
            </button>
          </li>
        ))}
        <li>
          {confirmReset ? (
            <div
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-belo-error/40 bg-belo-error/5 p-2.5"
              role="group"
              aria-label="Confirmar reinicio"
            >
              <span className="text-sm font-semibold text-belo-error">¿Borrar todo y empezar de cero?</span>
              <span className="ml-auto flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setConfirmReset(false);
                    void run('reiniciar');
                  }}
                  className="belo-btn belo-btn-primary !bg-belo-error !py-1.5 text-sm"
                >
                  Sí, reiniciar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="belo-btn belo-btn-ghost !py-1.5 text-sm"
                >
                  Cancelar
                </button>
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirmReset(true)}
              className="flex w-full items-center gap-3 rounded-2xl border border-dashed px-3 py-2 text-left text-sm font-semibold text-belo-error hover:border-belo-error disabled:opacity-60"
            >
              <span
                className="grid size-7 shrink-0 place-items-center rounded-full border border-belo-error/40"
                aria-hidden
              >
                {busy === 'reiniciar' ? '…' : 4}
              </span>
              <span className="flex items-center gap-1.5">
                <Icon name="refresh" size={14} /> {busy === 'reiniciar' ? 'Reiniciando…' : 'Reiniciar'}
              </span>
            </button>
          )}
        </li>
      </ol>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-belo-error/40 bg-belo-error/10 px-3 py-2 text-xs text-belo-error"
        >
          No se pudo hacer ese paso: {error}
        </p>
      )}
    </div>
  );
}

/** Columna del escritorio, al lado del chat. */
export function DemoGuideAside({ onRun }: { onRun: RunStep }) {
  return (
    <aside className="belo-card hidden h-fit p-5 lg:block" aria-labelledby="demo-guia">
      <p className="belo-label text-belo-violet-text">Para el jurado</p>
      <h2 id="demo-guia" className="mt-1 text-lg font-bold tracking-tight">
        Prueba la demo en 4 pasos
      </h2>
      <p className="mb-4 mt-1 text-xs text-belo-muted">
        Cada botón hace que pase algo en la cuenta de Francisco. El agente te escribe en el chat.
      </p>
      <Pasos onRun={onRun} />
    </aside>
  );
}

/**
 * Versión plegable del celular, encima del campo de texto. Se cierra sola después de cada paso.
 * `open` lo maneja el chat: abierta si la conversación está vacía, cerrada si ya hay mensajes.
 */
export function DemoGuideInline({
  onRun,
  open,
  setOpen,
}: {
  onRun: RunStep;
  open: boolean;
  setOpen: (v: boolean | ((o: boolean) => boolean)) => void;
}) {
  return (
    <div className="border-b lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="demo-pasos"
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-bold text-belo-violet-text"
      >
        <Icon name="chat" size={15} />
        Prueba la demo en 4 pasos
        <span className={`ml-auto transition ${open ? 'rotate-90' : ''}`} aria-hidden>
          <Icon name="forward" size={15} />
        </span>
      </button>
      {open && (
        <div id="demo-pasos" className="max-h-[42dvh] overflow-y-auto px-3 pb-3">
          <Pasos onRun={onRun} compact onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
