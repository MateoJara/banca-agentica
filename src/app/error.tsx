'use client';
// Si una pantalla falla (por ejemplo, Supabase o Belo no responden), se ve esto en vez de la pantalla
// genérica de Next. Deja claro que no se movió plata y ofrece reintentar. El código (digest) sirve para
// buscar el error en los registros de Vercel.
import Link from 'next/link';
import { useEffect } from 'react';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[pantalla]', error);
  }, [error]);

  return (
    <div className="belo-sky min-h-dvh font-sans">
      <div className="px-3 pt-3 sm:px-5 sm:pt-4">
        <SiteNav />
      </div>
      <main className="mx-auto max-w-md px-3 py-10 sm:px-5">
        <div className="belo-card space-y-4 p-8 text-center" role="alert">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-belo-violet-soft text-belo-violet-text">
            <Icon name="shield" size={26} />
          </span>
          <h1 className="belo-display text-4xl">Algo falló</h1>
          <p className="text-sm text-belo-muted">
            No pudimos cargar esta pantalla. <strong className="text-belo-ink">No se movió nada de tu plata.</strong>{' '}
            Suele pasar cuando un servicio tarda en responder: prueba de nuevo en unos segundos.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button type="button" onClick={reset} className="belo-btn belo-btn-primary">
              Intentar de nuevo
            </button>
            <Link href="/" className="belo-btn belo-btn-ghost">
              Ir al inicio
            </Link>
          </div>
          {error.digest && (
            <p className="text-xs text-belo-muted">
              Código del error: <span className="font-mono" translate="no">{error.digest}</span>
            </p>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
