// Página de inicio (issue #19): lo primero que ve el jurado al abrir el link de la demo.
// Dice qué es, lleva al chat y al panel, y muestra los saldos actuales de Francisco.
// Estilo: hero oscuro con rótulo grande y botones en píldora, como belo.app/co.
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { formatMoney } from '@/lib/agent/router';
import { getBelo, FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';

// Se calcula en cada petición, porque el saldo cambia durante la demo
export const dynamic = 'force-dynamic';

const REPO_URL = 'https://github.com/MateoJara/banca-agentica';

// Los 3 momentos que el jurado debe recordar (docs/PLAN-DOMINGO.md)
const MOMENTOS = [
  {
    label: 'Llega el pago',
    title: '“¡Te llegó tu pago de USD 1.800!”',
    text: 'Te propone cuánto va a impuestos, ahorro y el mes. Respondes “sí, adelante” y apruebas en Belo.',
  },
  {
    label: 'Sube el dólar',
    title: '“Ojo: el dólar está alto”',
    text: 'Te dice cuánto más recibirías si cambias hoy. Sin prometer nada y como mucho una vez al día.',
  },
  {
    label: 'Habla como un amigo',
    title: '“Ando antojado de unos tenis”',
    text: 'Entiende frases normales. Las cifras las pone el motor, nunca la IA, y nada se mueve sin tu sí.',
  },
];

const PASOS = [
  {
    n: '1',
    title: 'Llega el pago',
    text: 'En el chat, toca "Llega el pago de USD 1.800".',
    href: '/chat',
    cta: 'Ir al chat',
  },
  {
    n: '2',
    title: 'Aprueba',
    text: 'Responde "sí, adelante" y escribe el código en "Aprobar en Belo".',
    href: '/chat',
    cta: 'Ir al chat',
  },
  {
    n: '3',
    title: 'Mueve el día',
    text: 'Sube el dólar o pasa un día para ver la alerta y el recordatorio.',
    href: '/chat',
    cta: 'Ir al chat',
  },
  {
    n: '4',
    title: 'Háblale',
    text: 'Prueba "¿cómo está el dólar?" o "quiero ahorrar para un viaje".',
    href: '/chat',
    cta: 'Ir al chat',
  },
];

export default async function Home() {
  // Lee el estado compartido de la demo (Supabase), no solo la memoria de esta instancia
  const balances = await withDemoState(() => getBelo().getBalances(FRANCISCO_ID));

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-20 pt-4">
        <SiteNav active="inicio" />
        <div className="mx-auto mt-14 max-w-3xl text-center">
          <h1 className="belo-display text-5xl sm:text-7xl">
            Te pagan en dólares. <span className="text-belo-violet-text">Tu agente</span> lo reparte.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-white/75">
            Belita es una agente en WhatsApp que reparte tu pago entre impuestos, ahorro y el mes, te avisa cuando el dólar
            conviene y te recuerda tus pagos. Tú fijas las reglas y apruebas cada peso en Belo.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/chat" className="belo-btn belo-btn-white !px-7 !py-3 !text-base">
              Abrir el chat de Francisco
            </Link>
            <Link href="/panel" className="belo-btn belo-btn-on-dark !px-7 !py-3 !text-base">
              Ver el panel
            </Link>
          </div>
        </div>
      </header>

      {/* Franja de campaña, como los rótulos de belo.app ("GIRA SIN ROLLOS"): una sola por página (D25) */}
      <section aria-label="La idea en una frase" className="belo-strip mx-auto mt-10 max-w-[1100px] px-5">
        <p className="belo-campaign text-[clamp(3.25rem,11vw,8.5rem)] text-white">
          Cobra en dólares.
          <br />
          <span className="text-belo-mint">Vive en pesos.</span>
        </p>
        <p className="mt-4 max-w-md text-sm text-belo-faint">
          Francisco es diseñador en Bogotá, trabaja remoto y le pagan unos USD 1.800 al mes. Esta demo es su día: el agente propone, él decide y
          aprueba en Belo.
        </p>
      </section>

      <main className="belo-sky px-5 pb-4 pt-12">
        <div className="mx-auto max-w-[1100px] space-y-10">
          <section aria-label="Tres momentos">
            <h2 className="belo-display text-4xl sm:text-5xl">Tres momentos</h2>
            <ol className="mt-5 grid gap-4 md:grid-cols-3">
              {MOMENTOS.map((m) => (
                <li key={m.title} className="belo-card flex flex-col p-6">
                  <h3 className="text-lg font-bold">{m.title}</h3>
                  <p className="mt-1 flex-1 text-sm text-belo-muted">{m.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="Cómo probarlo">
            <h2 className="belo-display text-4xl sm:text-5xl">Cómo probarlo</h2>
            <ol className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {PASOS.map((p) => (
                <li key={p.n} className="belo-card flex flex-col p-6">
                  <span className="grid size-9 place-items-center rounded-full bg-belo-violet font-bold text-white">{p.n}</span>
                  <h3 className="mt-4 text-lg font-bold">{p.title}</h3>
                  <p className="mt-1 flex-1 text-sm text-belo-muted">{p.text}</p>
                  <Link href={p.href} className="mt-4 text-sm font-semibold text-belo-violet-text">
                    {p.cta} →
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <section aria-label="Reglas" className="grid gap-4 sm:grid-cols-2">
            <Link href="/reglas" className="belo-card block p-6 no-underline hover:border-belo-violet">
              <h2 className="text-lg font-bold">Tus reglas →</h2>
              <p className="mt-1 text-sm text-belo-muted">
                Qué hace el agente con la plata, qué siempre pregunta y qué nunca hace. Aquí las cambias.
              </p>
            </Link>
            <Link href="/perfiles" className="belo-card block p-6 no-underline hover:border-belo-violet">
              <h2 className="text-lg font-bold">Tres maneras de poner las reglas →</h2>
              <p className="mt-1 text-sm text-belo-muted">
                El mismo día de Francisco con tres perfiles, lado a lado. Solo para ver.
              </p>
            </Link>
          </section>

          <section aria-label="Saldos de Francisco" className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <article className="belo-feature rounded-3xl p-6">
              <p className="belo-label text-white/70">Saldos de Francisco ahora</p>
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
                <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet-text">
                  <Icon name="shield" size={20} />
                </span>
                <h2 className="text-lg font-bold">Control humano</h2>
              </div>
              <p className="mt-3 text-sm text-belo-muted">
                Reglas claras, topes diarios y mensuales, aprobación en Belo y una explicación de cada movimiento.
              </p>
              <a href={REPO_URL} className="mt-4 text-sm font-semibold text-belo-violet-text">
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
