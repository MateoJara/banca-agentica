// Vaciar la conversación con el agente ("borra el chat", "elimina la conversación que tenemos", "limpia los
// mensajes", "empecemos de cero"). Solo borra los mensajes: no toca la plata, las reglas, las metas ni las
// propuestas. También lo hace el botón "Vaciar chat" del chat web (DELETE /api/chat).

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Verbo de borrar en cualquier forma ("borra", "bórralo", "elimínalo", "vacía", "límpiame", "quiero borrar")
const VERBO = /\b(borr|elimin|vaci|limpi|resete|reinici|quit|despej)[a-z]*\b/;
// Lo que se borra: el chat o la conversación, nunca una meta, un recordatorio o un contacto
const OBJETO = /\b(chat|conversacion|conversaciones|mensajes|historial del chat|historial de (la )?conversacion|historial de mensajes|lo que hemos hablado|lo que hablamos)\b/;
const OTRA_COSA = /\b(meta|recordatorio|contacto|categoria|regla|sobre|propuesta|factura|pago|movimiento)s?\b/;
const DE_CERO = /^(empecemos|empezar|comencemos|arranquemos|volvamos a empezar)( de)? (cero|nuevo)( el chat| la conversacion)?$|^(nuevo chat|chat nuevo|nueva conversacion)$/;

/** ¿Pide vaciar el chat? Sin IA. */
export function isClearChat(text: string | undefined): boolean {
  const t = normalize(text ?? '');
  if (!t || t.length > 120) return false;
  if (DE_CERO.test(t)) return true;
  return VERBO.test(t) && OBJETO.test(t) && !OTRA_COSA.test(t.replace(OBJETO, ''));
}

export const CHAT_VACIADO =
  'Listo, vacié la conversación. Tu plata, tus reglas, tus metas y tus propuestas siguen igual (si tenías una pendiente, ' +
  'la ves en el panel). Escribe *menú* cuando quieras seguir.';
