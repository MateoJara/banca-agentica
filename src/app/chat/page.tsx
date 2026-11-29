// Chat web (H-30): respaldo de WhatsApp con la misma conversación. Layout de
// Mockups estilo/chat_asistente_belo_ahorro_ia: barra, tarjeta de chat y tres notas debajo.
import type { Metadata } from 'next';
import { Icon, type IconName } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { ChatClient } from './ChatClient';

export const metadata: Metadata = { title: 'Chat · Banca agéntica' };

const NOTAS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'bot', title: 'Tú fijas las reglas', text: 'El agente solo propone dentro del colchón y los topes que definiste.' },
  { icon: 'hourglass', title: 'Nada sin tu aprobación', text: 'Cada operación se aprueba en Belo con link y código, y vence a los 15 minutos.' },
  { icon: 'receipt', title: 'Todo con su cuenta', text: 'Escribe "por qué" y te explica la regla, los datos y la cuenta de cada propuesta.' },
];

export default function ChatPage() {
  return (
    <div className="belo-sky min-h-dvh font-sans">
      <div className="px-3 pt-3 sm:px-5 sm:pt-4">
        <SiteNav active="chat" />
      </div>
      <main className="mx-auto max-w-3xl space-y-5 lg:max-w-6xl px-3 py-3 sm:px-5 sm:py-6">
        <ChatClient />
        <div className="grid gap-3 sm:grid-cols-3">
          {NOTAS.map((n) => (
            <article key={n.title} className="belo-card flex gap-3 !rounded-2xl p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-belo-violet-soft text-belo-violet-text">
                <Icon name={n.icon} size={18} />
              </span>
              <div>
                <h2 className="text-sm font-bold">{n.title}</h2>
                <p className="mt-0.5 text-xs text-belo-muted">{n.text}</p>
              </div>
            </article>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
