'use client';
// "Borrar mis datos" en dos pasos: el primer toque pregunta, el segundo borra. El foco queda en "No".
import { useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded border border-red-600/60 px-3 py-1 font-semibold text-red-400 hover:bg-red-600/10">
      {pending ? 'Borrando…' : 'Sí, borrar'}
    </button>
  );
}

export function DeleteDataButton({ action }: { action: () => void | Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const noRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) noRef.current?.focus();
  }, [asking]);

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="rounded border px-3 py-1.5 font-medium hover:bg-white/10">
        Borrar mis datos
      </button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar borrado">
      <span aria-live="polite">¿Borrar tu conversación, tus cambios y tus operaciones? No se puede deshacer.</span>
      <ConfirmButton />
      <button ref={noRef} type="button" onClick={() => setAsking(false)} className="rounded border px-3 py-1 font-semibold hover:bg-white/10">
        No
      </button>
    </form>
  );
}
