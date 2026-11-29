// Página que no existe (404), en español y con el estilo de la app, en vez de la de Next.
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';

export const metadata: Metadata = { title: 'Página no encontrada · Banca agéntica' };

export default function NotFound() {
  return (
    <div className="belo-sky min-h-dvh font-sans">
      <div className="px-3 pt-3 sm:px-5 sm:pt-4">
        <SiteNav />
      </div>
      <main className="mx-auto max-w-md px-3 py-10 sm:px-5">
        <div className="belo-card space-y-4 p-8 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-belo-violet-soft text-belo-violet-text">
            <Icon name="search" size={26} />
          </span>
          <h1 className="belo-display text-4xl">Esta página no existe</h1>
          <p className="text-sm text-belo-muted">Revisa el link o vuelve al inicio para seguir con la demo.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/" className="belo-btn belo-btn-primary">
              Ir al inicio
            </Link>
            <Link href="/chat" className="belo-btn belo-btn-ghost">
              Ir al chat
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
