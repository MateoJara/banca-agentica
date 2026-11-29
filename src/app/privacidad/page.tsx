// Política de privacidad de la demo. Meta la pide para publicar la app de WhatsApp (API oficial).
// Deja claro que es un proyecto de prueba de un hackathon, no un producto ni un servicio real.
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Política de privacidad · Agente de ahorro (prueba de hackathon)',
};

const REPO = 'https://github.com/MateoJara/banca-agentica';

export default function PrivacidadPage() {
  return (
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
        <p className="opacity-70">Prototipo de hackathon · Vigente mientras dure la prueba (28 nov a 1 dic de 2026)</p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Qué datos usa</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Los mensajes que le escriben al número de prueba de WhatsApp o al chat web, solo para contestarlos. Las únicas
            personas que pueden escribirle son las del equipo, que Meta registra como destinatarios de prueba.
          </li>
          <li>
            El número de WhatsApp de quien escribe, solo para comprobar que es un número del equipo antes de responder.
          </li>
          <li>
            Las fotos de facturas que se manden desde el chat web, solo para leer el total, a quién se paga y la fecha. La
            foto no se guarda: se envía una vez para leerla y en la conversación solo queda el aviso &ldquo;Foto de una
            factura&rdquo;.
          </li>
          <li>Datos ficticios de una usuaria inventada (&ldquo;Laura&rdquo;): saldos, metas y reglas de ahorro de mentira.</li>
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
          revocar tu autorización en cualquier momento, por el canal de contacto de abajo.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Dónde se guardan y cuándo se borran</h2>
        <p>
          El estado de la demo (la conversación y los datos ficticios) se guarda en una base de datos de prueba mientras
          dura el hackathon. Al terminar el evento, el equipo borra esos datos y la app de prueba de WhatsApp.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Contacto</h2>
        <p>
          Para cualquier pregunta o para pedir que se borre un dato, abre un issue en el{' '}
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
  );
}
