'use client';
// Si el resumen no se pudo armar (por ejemplo, el estado de la demo no cargó), se dice qué pasó y se puede
// intentar de nuevo sin perder nada.
import Link from 'next/link';

export default function ResumenError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-belo-canvas px-5 font-sans">
      <div className="belo-card max-w-md p-8 text-center">
        <p className="belo-label">Resumen</p>
        <h1 className="mt-2 text-2xl font-bold text-belo-ink">No pudimos sumar tu año</h1>
        <p className="mt-2 text-sm">
          Falló la lectura de tus movimientos. Tu plata no se movió. Intenta de nuevo; si sigue, revisa el panel.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="belo-btn belo-btn-primary">
            Intentar de nuevo
          </button>
          <Link href="/panel" className="belo-btn belo-btn-ghost">
            Ir al panel
          </Link>
        </div>
      </div>
    </div>
  );
}
