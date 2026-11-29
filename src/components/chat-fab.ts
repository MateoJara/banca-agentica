// Dónde se ve el botón flotante del chat: en todas partes menos en el chat mismo y en /aprobar
// (ahí hay que concentrarse en el código y el asistente nunca lo ve).
export function showChatFab(path: string): boolean {
  return !(path === '/chat' || path.startsWith('/chat/') || path === '/aprobar' || path.startsWith('/aprobar/'));
}
