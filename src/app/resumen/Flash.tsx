'use client';
// Aviso después de guardar en /resumen: vuelve a la sección donde estaba Francisco (el redirect pierde el #ancla)
// y muestra el resultado flotando abajo. Los errores se quedan hasta cerrarlos.
import { useEffect, useState } from 'react';

export function Flash({ ok, error, at }: { ok?: string; error?: string; at?: string }) {
  const [open, setOpen] = useState(Boolean(ok || error));
  useEffect(() => {
    if (!ok && !error) return;
    setOpen(true);
    if (at && /^[a-z-]+$/.test(at)) document.getElementById(at)?.scrollIntoView({ block: 'start' });
    if (error) return;
    const t = setTimeout(() => setOpen(false), 4500);
    return () => clearTimeout(t);
  }, [ok, error, at]);
  if (!open || (!ok && !error)) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 sm:bottom-8">
      <p
        role={error ? 'alert' : 'status'}
        className={`belo-pop pointer-events-auto flex max-w-md items-center gap-3 rounded-full border px-5 py-3 text-sm font-medium shadow-2xl shadow-black/40 backdrop-blur ${
          error ? 'border-belo-error/40 bg-[#2a1214]/95 text-belo-error' : 'border-belo-mint/30 bg-[#0f1f18]/95 text-belo-mint'
        }`}
      >
        <span aria-hidden="true">{error ? '!' : '✓'}</span>
        <span>{error ?? ok}</span>
        <button type="button" onClick={() => setOpen(false)} className="ml-1 text-white/60 hover:text-white" aria-label="Cerrar aviso">
          ×
        </button>
      </p>
    </div>
  );
}
