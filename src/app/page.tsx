// Página de inicio (issue #19): lo primero que ve el jurado al abrir el link de la demo.
// Dice qué es, lleva al chat y al panel, y muestra los saldos actuales de Laura.
import Link from 'next/link';
import { formatMoney } from '@/lib/agent/router';
import { getBelo, LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';

// Se calcula en cada petición, porque el saldo cambia durante la demo
export const dynamic = 'force-dynamic';

const REPO_URL = 'https://github.com/MateoJara/banca-agentica';

export default async function Home() {
  // Lee el estado compartido de la demo (Supabase), no solo la memoria de esta instancia
  const balances = await withDemoState(() => getBelo().getBalances(LAURA_ID));

  return (
    <main className="mx-auto max-w-2xl space-y-8 p-6 font-sans">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-wide opacity-60">Equipo Piedra-hito · Hackathon 30X · Reto Belo</p>
        <h1 className="text-3xl font-semibold">Banca agéntica</h1>
        <p className="text-base opacity-80">
          Un agente que le ayuda a Laura con su plata desde WhatsApp. Le pagan en dólares: el agente le
          propone repartir el pago entre impuestos, ahorro y lo del mes, le avisa cuando el dólar está alto
          y le recuerda sus pagos. Ella fija las reglas, cada operación se aprueba en Belo con link y código,
          y el agente explica qué hizo, por qué y con cuánta plata.
        </p>
      </header>

      <nav className="grid gap-3 sm:grid-cols-2" aria-label="Demo">
        <Link
          href="/chat"
          className="rounded-lg border p-4 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <span className="block text-lg font-semibold">Chat de Laura →</span>
          <span className="block text-sm opacity-70">La misma conversación que por WhatsApp</span>
        </Link>
        <Link
          href="/panel"
          className="rounded-lg border p-4 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <span className="block text-lg font-semibold">Panel de demo →</span>
          <span className="block text-sm opacity-70">Simular el pago, mover el dólar, adelantar el reloj y reiniciar</span>
        </Link>
      </nav>

      {/* Pantallas de P2 (H-70, H-72): las reglas de Laura y cómo cambian lo que hace el agente */}
      <nav className="grid gap-3 sm:grid-cols-2" aria-label="Reglas">
        <Link href="/perfiles" className="rounded-lg border border-dashed p-3 hover:bg-black/5 dark:hover:bg-white/10">
          <span className="block font-semibold">Tres maneras de poner las reglas →</span>
          <span className="block text-sm opacity-70">El mismo día de Laura con tres perfiles, lado a lado. Solo para ver</span>
        </Link>
        <Link href="/reglas" className="rounded-lg border border-dashed p-3 hover:bg-black/5 dark:hover:bg-white/10">
          <span className="block font-semibold">Tus reglas →</span>
          <span className="block text-sm opacity-70">Qué hace el agente con la plata, qué siempre pregunta y qué nunca hace</span>
        </Link>
      </nav>

      <section className="space-y-2">
        <h2 className="font-semibold">Cómo probarlo</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>
            En el <Link href="/panel" className="underline">panel</Link>, pulsa <strong>Reiniciar demo</strong>. Luego
            simula un <strong>Ingreso</strong> en <strong>Dólares (USDT)</strong> de <strong>1800</strong>: es el pago
            de Laura.
          </li>
          <li>
            En el <Link href="/chat" className="underline">chat</Link> llega la propuesta para repartir el pago.
            Responde <strong>sí, adelante</strong>, abre el link y aprueba con el código del correo simulado.
          </li>
          <li>
            En el panel sube el dólar a <strong>$4.200</strong>: llega la alerta de tasa. Con{' '}
            <strong>Adelantar 24 h</strong> llega el recordatorio del internet.
          </li>
          <li>
            Escríbele como a un amigo, o prueba <strong>por qué</strong>, <strong>metas</strong>,{' '}
            <strong>resumen</strong> o <strong>¿me alcanza para 280 mil?</strong>
          </li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Saldos de Laura ahora</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {balances.map((b) => (
            <li key={b.currency} className="flex flex-wrap justify-between gap-x-3 rounded border p-3">
              <span>{b.currency === 'COLt' ? 'Pesos (COLt)' : 'Dólares (USDT)'}</span>
              <span className="font-mono">{formatMoney({ amount: b.available, currency: b.currency })}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs opacity-60">Belo simulado con datos ficticios. Nada de esto es plata real.</p>
      </section>

      <footer className="text-sm opacity-70">
        Código y arquitectura en{' '}
        <a href={REPO_URL} className="underline">
          GitHub
        </a>
        .
      </footer>
    </main>
  );
}
