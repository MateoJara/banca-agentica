'use client';
// Botón flotante para entrar al chat desde cualquier pantalla. Se oculta en el chat mismo y en /aprobar
// (ahí hay que concentrarse en el código y el asistente nunca lo ve).
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { showChatFab } from './chat-fab';
import { Icon } from './icons';

export function ChatFab() {
  const path = usePathname();
  if (!showChatFab(path)) return null;
  return (
    <Link
      href="/chat"
      aria-label="Abrir el chat con el agente"
      className="belo-btn belo-btn-primary belo-fab fixed bottom-5 right-5 z-40 !px-5 !py-3 text-base shadow-xl shadow-belo-violet/40"
    >
      <Icon name="spark" size={18} /> Hablar con el agente
    </Link>
  );
}
