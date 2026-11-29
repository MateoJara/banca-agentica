// Borrar desde el chat lo que Francisco creó: "borra la meta Moto", "borra el recordatorio de Netflix" y
// "borra a @sofi-nueva de mis contactos". Nada de esto mueve plata. Lo que trae la demo (metas Ahorro y Viaje,
// arriendo, internet y los contactos del guion) no se borra: lo protegen el orquestador y el Belo simulado.

export type DeleteRequest = { kind: 'goal' | 'bill' | 'contact'; name: string };

const VERB = '(?:por favor |porfa )?(?:borra|borrar|borrame|elimina|eliminar|eliminame|quita|quitar|quitame)';

const norm = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.!¡¿?*]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const GOAL = new RegExp(`^${VERB} (?:la |mi )?meta (?:para el |para la |del |de |para )?(.+)$`);
const BILL = new RegExp(`^${VERB} (?:el |mi )?recordatorio (?:para pagar |de pagar |del |de |para )?(?:el |la )?(.+)$`);
const CONTACT_A = new RegExp(`^${VERB} (?:a )?(.+?) de (?:mis |los )?contactos$`);
const CONTACT_B = new RegExp(`^${VERB} (?:el |al )?contacto (?:de )?(.+)$`);

/** Pedido de borrar, o null si el mensaje no es de borrar. */
export function parseDelete(text: string | undefined): DeleteRequest | null {
  if (!text) return null;
  const t = norm(text);
  // El belotag se toma del texto original (puede traer guiones o puntos)
  const tag = /@[a-z0-9][a-z0-9._-]*/i.exec(text)?.[0]?.toLowerCase();
  let m = GOAL.exec(t);
  if (m) return { kind: 'goal', name: m[1].trim() };
  m = BILL.exec(t);
  if (m) return { kind: 'bill', name: m[1].trim() };
  m = CONTACT_A.exec(t) ?? CONTACT_B.exec(t);
  if (m) return { kind: 'contact', name: tag ?? m[1].trim() };
  return null;
}

type Result<K extends string> = { ok: true } & Record<K, { name: string }> | { ok: false; reason: string };

export type DeleteDeps = {
  removeGoal(userId: string, name: string): Result<'goal'>;
  removeBill(userId: string, name: string): Result<'bill'>;
  removeContact(userId: string, name: string): { ok: true; contact: { name: string; belotag: string } } | { ok: false; reason: string };
};

/** Borra y responde en una frase. Nunca lanza. */
export function deleteReply(userId: string, req: DeleteRequest, deps: DeleteDeps): string {
  try {
    if (req.kind === 'goal') {
      const r = deps.removeGoal(userId, req.name);
      return r.ok ? `Listo, borré la meta ${r.goal.name}. Tu plata sigue igual en Belo: la meta solo era una etiqueta.` : `${r.reason}.`;
    }
    if (req.kind === 'bill') {
      const r = deps.removeBill(userId, req.name);
      return r.ok ? `Listo, ya no te recuerdo pagar ${r.bill.name}.` : `${r.reason}.`;
    }
    const r = deps.removeContact(userId, req.name);
    return r.ok ? `Listo, borré a ${r.contact.name} (${r.contact.belotag}) de tus contactos.` : `${r.reason}.`;
  } catch (e) {
    return e instanceof Error ? `${e.message}.` : 'No pude borrar eso.';
  }
}
