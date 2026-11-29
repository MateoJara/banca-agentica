// Página de inicio (issue #19): lo primero que ve el jurado al abrir el link de la demo.
// Dice qué es, lleva al chat y al panel, y muestra los saldos actuales de Laura.
// Estilo: hero oscuro con rótulo grande y botones en píldora, como belo.app/co.
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { formatMoney } from '@/lib/agent/router';
import { getBelo, LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';

// Se calcula en cada petición, porque el saldo cambia durante la demo
export const dynamic = 'force-dynamic';

const REPO_URL = 'https://github.com/MateoJara/banca-agentica';

const PASOS = [
  {
    n: '1',
    title: 'Mueve el reloj',
    text: 'En el panel pulsa Reiniciar demo y luego +4 h reloj. El agente detecta que el saldo lleva horas quieto.',
    href: '/panel',
    cta: 'Ir al panel',
  },
  {
    n: '2',
    title: 'Responde la propuesta',
    text: 'En el chat llega la propuesta con la regla, la cuenta y cuánto te queda. Escribe "sí, adelante".',
    href: '/chat',
    cta: 'Ir al chat',
  },
  {
    n: '3',
    title: 'Aprueba en Belo',
    text: 'Abre el link, escribe el código del correo simulado y vuelve al chat. Prueba "por qué", "metas" o "¿me alcanza para 280 mil?".',
    href: '/chat',
    cta: 'Ver el resultado',
  },
];

export default async function Home() {
  // Lee el estado compartido de la demo (Supabase), no solo la memoria de esta instancia
  const balances = await withDemoState(() => getBelo().getBalances(LAURA_ID));

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-20 pt-4">
        <SiteNav active="inicio" />
        <div className="mx-auto mt-14 max-w-3xl text-center">
          <span className="belo-label inline-block rounded-full border border-white/20 bg-belo-violet px-4 py-1.5 text-[11px]">
            Equipo Piedra-hito · Hackathon 30X · Reto Belo
          </span>
          <h1 className="belo-display mt-6 text-6xl sm:text-8xl">
            Ahorra <span className="text-belo-mint">sin abrir</span> otra app
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-white/75">
            Un agente que ahorra por Laura desde WhatsApp. Ella fija las reglas, cada operación se aprueba en Belo con
            link y código, y el agente explica qué hizo, por qué y con cuánta plata.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/chat" className="belo-btn belo-btn-white !px-7 !py-3 !text-base">
              Abrir el chat de Laura
            </Link>
            <Link href="/panel" className="belo-btn belo-btn-on-dark !px-7 !py-3 !text-base">
              Panel de demo
            </Link>
          </div>
        </div>
      </header>

      <main className="belo-sky -mt-10 px-5 pb-4 pt-16">
        <div className="mx-auto max-w-[1100px] space-y-10">
          <section aria-label="Cómo probarlo">
            <h2 className="belo-display text-4xl sm:text-5xl">Cómo probarlo</h2>
            <ol className="mt-5 grid gap-4 md:grid-cols-3">
              {PASOS.map((p) => (
                <li key={p.n} className="belo-card flex flex-col p-6">
                  <span className="grid size-9 place-items-center rounded-full bg-belo-violet font-bold text-white">{p.n}</span>
                  <h3 className="mt-4 text-lg font-bold">{p.title}</h3>
                  <p className="mt-1 flex-1 text-sm text-belo-muted">{p.text}</p>
                  <Link href={p.href} className="mt-4 text-sm font-semibold text-belo-violet">
                    {p.cta} →
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="Saldos de Laura" className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <article className="belo-feature rounded-3xl p-6">
              <p className="belo-label text-white/70">Saldos de Laura ahora</p>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                {balances.map((b) => (
                  <li key={b.currency}>
                    <p className="text-sm text-white/70">{b.currency === 'COLt' ? 'Pesos (COLt)' : 'Dólares (USDT)'}</p>
                    <p className="text-3xl font-extrabold tracking-tight">
                      {formatMoney({ amount: b.available, currency: b.currency })}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-white/10 pt-3 text-xs text-white/60">
                Belo simulado con datos ficticios. Nada de esto es plata real.
              </p>
            </article>
            <article className="belo-card flex flex-col justify-between p-6">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet">
                  <Icon name="shield" size={20} />
                </span>
                <h2 className="text-lg font-bold">Control humano</h2>
              </div>
              <p className="mt-3 text-sm text-belo-muted">
                Reglas claras, topes diarios y mensuales, aprobación en Belo y una explicación de cada movimiento.
              </p>
              <a href={REPO_URL} className="mt-4 text-sm font-semibold text-belo-violet">
                Código y arquitectura en GitHub →
              </a>
            </article>
          </section>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
