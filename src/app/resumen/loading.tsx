// Mientras se arma el resumen: guarda el lugar de cada bloque para que la página no salte al llegar los datos.
import { SiteNav } from '@/components/Shell';

const Block = ({ className }: { className: string }) => <div className={`animate-pulse rounded-3xl bg-white/[0.04] ${className}`} />;

export default function Loading() {
  return (
    <div className="min-h-dvh bg-belo-canvas font-sans" aria-busy="true">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="resumen" />
        <div className="mx-auto mt-8 max-w-[1280px]">
          <Block className="h-7 w-40 !rounded-full" />
          <Block className="mt-3 h-14 w-72" />
          <p className="mt-3 text-sm text-white/60" role="status">
            Sumando tu año…
          </p>
        </div>
      </header>
      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
        <div className="mx-auto grid max-w-[1280px] gap-6">
          <div className="grid gap-4 lg:grid-cols-[1.3fr_2fr]">
            <Block className="h-56" />
            <div className="grid grid-cols-2 gap-4">
              <Block className="h-24" />
              <Block className="h-24" />
              <Block className="h-24" />
              <Block className="h-24" />
            </div>
          </div>
          <Block className="h-96" />
        </div>
      </main>
    </div>
  );
}
