// Política de privacidad de la demo. Meta la pide para publicar la app de WhatsApp (API oficial).
// Deja claro que es un proyecto de prueba de un hackathon, no un producto ni un servicio real.
import type { Metadata } from 'next';
import Link from 'next/link';
import { deleteMyDataAction } from './actions';
import { DeleteDataButton } from './delete-button';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { supabaseStorage } from '@/lib/db/demo-state';

export const metadata: Metadata = {
  title: 'Política de privacidad · Agente de ahorro (prueba de hackathon)',
};

const REPO = 'https://github.com/MateoJara/banca-agentica';

export default async function PrivacidadPage({ searchParams }: { searchParams: Promise<{ error?: string; borrado?: string }> }) {
  const { error, borrado } = await searchParams;
  // D29: en producción todos comparten el mismo Francisco (sin DEMO_PER_SESSION). Entonces no hay datos
  // "tuyos" que descargar o borrar desde aquí: se dice, y se ocultan los botones (igual se negarían).
  const perSession = supabaseStorage() === null || process.env.DEMO_PER_SESSION === '1';
  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <div className="px-5 pt-4">
        <SiteNav />
      </div>
    <main className="mx-auto max-w-2xl space-y-6 p-6 font-sans text-sm leading-relaxed">
      <aside role="note" className="rounded-lg border-2 border-amber-500 bg-amber-500/10 p-4">
        <p className="font-semibold">Esto es una prueba, no un servicio real.</p>
        <p>
          &ldquo;Agente de ahorro&rdquo; es un prototipo hecho por un equipo para el Hackathon 30X (reto
          Banca agéntica, noviembre de 2026). No es un producto, no maneja plata real y no es un servicio de Belo, de Meta
          ni de WhatsApp. Todos los saldos, movimientos y personas que muestra son inventados.
        </p>
      </aside>

      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Política de privacidad</h1>
        <p className="opacity-70">Prototipo de hackathon · Vigente mientras dure la prueba (28 nov a 3 dic de 2026)</p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Qué datos usa</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Los mensajes que le escriben al número de prueba de WhatsApp o al chat web, solo para contestarlos. Al número de
            WhatsApp solo le pueden escribir las personas del equipo, que Meta registra como destinatarios de prueba; el chat
            web está abierto para probar la demo.
          </li>
          <li>
            El número de WhatsApp de quien escribe, solo para comprobar que es un número del equipo antes de responder.
          </li>
          <li>
            Las fotos de facturas que se manden desde el chat web, solo para leer el total, a quién se paga y la fecha. La
            foto no se guarda: se envía una vez para leerla y en la conversación solo queda el aviso &ldquo;Foto de una
            factura&rdquo;.
          </li>
          <li>Datos ficticios de un usuario inventado (&ldquo;Francisco&rdquo;): saldos, metas y reglas de ahorro de mentira.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Qué no hace</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>No mueve plata real ni se conecta a cuentas bancarias de nadie.</li>
          <li>No pide contraseñas, códigos de aprobación ni datos bancarios.</li>
          <li>No vende datos ni los usa para publicidad.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Quién procesa los datos</h2>
        <p>
          Para funcionar, los mensajes pasan por proveedores que actúan como encargados: Meta (WhatsApp) para enviar y
          recibir mensajes, Vercel para alojar la app, Supabase para guardar el estado de la demo y, cuando está activa,
          Google (Gemini) para entender el texto y leer las fotos de facturas. No se entregan datos a nadie más.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Responsable y tus derechos</h2>
        <p>
          Responsable del tratamiento: el equipo del proyecto &ldquo;Banca Agéntica&rdquo; del Hackathon 30X. Al escribirle
          al número de prueba o al chat aceptas que tus mensajes se usen solo para lo descrito aquí. Como titular de los
          datos (Ley 1581 de 2012, Colombia) puedes conocer, actualizar, rectificar o pedir que se borren tus datos, y
          revocar tu autorización en cualquier momento, con lo que explica &ldquo;Tus datos en esta demo&rdquo; o por el canal de
          contacto.
        </p>
      </section>

      <section id="tus-datos" className="scroll-mt-6 space-y-3 rounded-lg border p-4">
        <h2 className="text-lg font-semibold">Tus datos en esta demo</h2>
        {perSession ? (
          <p>
            Cada navegador tiene su propio Francisco. Desde aquí puedes ver todo lo que la demo guarda de tu sesión (tu
            conversación, tus reglas y sus cambios, tus propuestas y operaciones) o borrarlo. No aplica a WhatsApp ni al
            modo grabación, que comparten un solo Francisco: para eso usa el contacto de abajo.
          </p>
        ) : (
          <p>
            En esta demo todos los navegadores y WhatsApp comparten el mismo Francisco, así que lo que escribes en el chat
            queda en esa conversación común. Para borrarla, escribe &ldquo;borra el chat&rdquo; o usa la papelera del chat (la
            vacía para todos, sin tocar la plata de la demo); para cualquier otra cosa, usa el contacto de abajo.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded border border-red-600/40 bg-red-600/10 p-3">
            {error}
          </p>
        )}
        {borrado !== undefined && !error && (
          <p role="status" className="rounded border border-green-600/40 bg-green-600/10 p-3">
            Listo, borré tus datos. Tu Francisco volvió al inicio.
          </p>
        )}
        {perSession && (
        <div className="flex flex-wrap items-center gap-3">
          {/* <a> y no <Link>: es una descarga, no una página */}
          <a href="/api/mis-datos" download className="rounded border px-3 py-1.5 font-medium hover:bg-white/10">
            Descargar mis datos
          </a>
          <DeleteDataButton action={deleteMyDataAction} />
        </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Dónde se guardan y cuándo se borran</h2>
        <p>
          El estado de la demo (la conversación y los datos ficticios) se guarda en una base de datos de prueba mientras
          dura el hackathon. A más tardar el 3 de diciembre de 2026, el equipo borra esos datos y la app de prueba de
          WhatsApp. Si el equipo pasa a otra fase del hackathon, la prueba sigue y esta fecha se actualiza aquí antes de
          que venza.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Contacto</h2>
        <p>
          Para cualquier pregunta, o para pedir que se borre un dato de WhatsApp, abre un issue en el{' '}
          <a href={REPO} className="underline">
            repositorio público del proyecto
          </a>
          .
        </p>
      </section>

      <Link href="/" className="inline-block underline">
        Volver al inicio
      </Link>
    </main>
      <SiteFooter />
    </div>
  );
}
