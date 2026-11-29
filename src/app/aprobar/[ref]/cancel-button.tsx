'use client';
// "Cancelar operación" en dos pasos: el primer toque pregunta, el segundo cancela. Así un toque sin
// querer en el celular no cancela la operación. Sin ventanas emergentes.
import { useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-full bg-belo-error/15 px-3 py-1 font-semibold text-belo-error hover:bg-belo-error/25"
    >
      {pending ? 'Cancelando…' : 'Sí, cancelar'}
    </button>
  );
}

export function CancelButton({ action }: { action: () => void | Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const noRef = useRef<HTMLButtonElement>(null);

  // Al preguntar, el foco va a "No": Enter por error no cancela
  useEffect(() => {
    if (asking) noRef.current?.focus();
  }, [asking]);

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="font-semibold text-belo-error underline-offset-2 hover:underline"
      >
        Cancelar operación
      </button>
    );
  }

  return (
    <form action={action} className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar cancelación">
      <span className="text-belo-muted" aria-live="polite">
        ¿Cancelar? No se moverá nada.
      </span>
      <ConfirmButton />
      <button
        ref={noRef}
        type="button"
        onClick={() => setAsking(false)}
        className="rounded-full border px-3 py-1 font-semibold hover:bg-white/10"
      >
        No
      </button>
    </form>
  );
}
