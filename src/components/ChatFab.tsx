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
      className="belo-btn belo-btn-primary belo-fab fixed bottom-4 right-4 z-40 size-14 !p-0 text-base shadow-xl shadow-belo-violet/40 sm:bottom-5 sm:right-5 sm:size-auto sm:!px-5 sm:!py-3"
    >
      {/* En el celular queda solo el ícono para no tapar los formularios */}
      <Icon name="spark" size={20} /> <span className="hidden sm:inline">Hablar con el agente</span>
    </Link>
  );
}
