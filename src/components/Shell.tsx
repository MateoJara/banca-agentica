// Navegación y pie comunes (estilo de Mockups estilo/ con la barra en píldora de belo.app).
import Link from 'next/link';
import { Icon } from './icons';
import { OnboardingButton } from './Onboarding';

const REPO_URL = 'https://github.com/MateoJara/banca-agentica';

export type NavKey = 'inicio' | 'panel' | 'resumen' | 'metas' | 'reglas' | 'historial' | 'chat';

const TABS: { href: string; label: string; key?: NavKey }[] = [
  { href: '/panel', label: 'Panel', key: 'panel' },
  { href: '/resumen', label: 'Resumen', key: 'resumen' },
  { href: '/metas', label: 'Metas', key: 'metas' },
  { href: '/reglas', label: 'Reglas', key: 'reglas' },
  { href: '/historial', label: 'Historial', key: 'historial' },
];

/**
 * Barra superior: píldora casi negra con la marca, las secciones y quién usa la demo.
 * `pending` = propuestas que esperan a Francisco; si es mayor que 0 la campana lo muestra y lleva a ellas.
 */
export function SiteNav({ active, pending }: { active?: NavKey; pending?: number }) {
  // En el celular las secciones no caben en la píldora: van en una fila aparte, debajo (menos en el chat
  // y en /aprobar, donde la pantalla es para una sola cosa)
  const mobileTabs = active !== undefined && active !== 'chat';
  return (
    <>
      <nav
        aria-label="Principal"
        className="mx-auto flex max-w-[1280px] items-center gap-3 rounded-full border border-white/10 bg-belo-night px-4 py-2.5 text-white shadow-lg shadow-black/20"
      >
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-xl bg-belo-violet">
            <Icon name="chat" size={16} />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold tracking-tight">Banca agéntica</span>
            <span className="belo-label block text-[9px] text-belo-mint">ahorro sobre Belo</span>
          </span>
        </Link>

        <div className="mx-auto hidden gap-1 rounded-full border border-white/10 bg-white/5 p-1 md:flex">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.key && t.key === active ? 'page' : undefined}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                t.key && t.key === active ? 'bg-belo-violet text-white' : 'text-white/70 hover:text-white'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {/* Vuelve a abrir la bienvenida (components/Onboarding.tsx) */}
          <OnboardingButton />
          <Link
            href="/panel?f=pendientes#historial"
            aria-label={pending ? `${pending} propuestas esperan tu respuesta` : 'Sin propuestas pendientes'}
            className="relative grid size-9 place-items-center rounded-full border border-white/10 text-white/80 hover:text-white"
          >
            <Icon name="bell" size={16} />
            {pending ? (
              <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-belo-mint px-1 text-[10px] font-bold leading-4 text-black">
                {pending}
              </span>
            ) : null}
          </Link>
          <span className="hidden items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs sm:flex">
            <span className="size-2 rounded-full bg-belo-mint" />
            Francisco · Bogotá
          </span>
          {/* El chat es la puerta principal de la demo: botón propio, siempre a la vista y en todos los tamaños */}
          <Link
            href="/chat"
            aria-current={active === 'chat' ? 'page' : undefined}
            className={`belo-btn !py-1.5 ${active === 'chat' ? 'belo-btn-white' : 'belo-btn-mint'}`}
          >
            <Icon name="chat" size={15} /> Chat
          </Link>
        </div>
      </nav>
      {mobileTabs && (
        <div
          aria-label="Secciones"
          role="navigation"
          className="belo-noscroll mx-auto mt-3 flex max-w-[1280px] gap-1 overflow-x-auto rounded-full border border-white/10 bg-belo-night/90 p-1 md:hidden"
        >
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.key === active ? 'page' : undefined}
              className={`flex-1 shrink-0 rounded-full px-3 py-1.5 text-center text-sm font-medium ${
                t.key === active ? 'bg-belo-violet text-white' : 'text-white/75'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-12 flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 pb-8 text-xs text-belo-muted">
      <p>
        <strong className="text-belo-ink">Banca agéntica</strong> · Equipo Piedra-hito · Hackathon 30X · Belo simulado
        con datos ficticios
      </p>
      <p className="flex gap-4">
        <Link href="/panel" className="hover:text-belo-ink">
          Panel
        </Link>
        <Link href="/chat" className="hover:text-belo-ink">
          Chat
        </Link>
        <a href={REPO_URL} className="hover:text-belo-ink">
          GitHub
        </a>
      </p>
    </footer>
  );
}
