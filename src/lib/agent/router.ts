// Router de comandos (H-32). Lo usan igual el chat web y WhatsApp (H-30, H-31):
// el mismo texto de entrada produce el mismo texto de salida en ambos canales.
// No mueve plata: solo lee el saldo a través de las dependencias que recibe.
import Decimal from 'decimal.js';
import type { Command, InboundMessage, Money } from '@/contratos';
import type { ChatCard } from './cards';
import { formatMoney } from '@/lib/format';
import { parseAmountCop } from './amount';
import type { GoalProgress } from '@/lib/engine/goals';
import type { ConverseResult } from './conversation';
import { parseTool } from './tool-parse';
import type { ToolCommand } from './tools';
import type { Interpreted } from './interpreter';
import { invoiceReply, invoiceTextFrom, type InvoiceDeps } from './invoice-chat';
import { parseSaveContact, QUE_BELOTAG, type ContactOffer, type SaveContactRequest } from './contacts';
import { parseContactsQuery, type ContactsQuery } from './contacts-list';
import { parseHistoryQuery, type HistoryQuery } from './history-chat';
import { isClearChat } from './clear-chat';
import { parseDelete, type DeleteRequest } from './delete-chat';
import {
  DIVIDIR_SIN_PAGADOR,
  ENVIO_EN_DOLARES,
  isUsdSend,
  parseTransfer,
  transfersNotReady,
  transferText,
  type TransferCommand,
  type TransferResult,
} from './transfers';

/** Lo que el router necesita de otros módulos. Se inyecta para poder simularlo. */
export type RouterDeps = {
  /** Guarda un contacto ("guarda a @x como Nombre" o "guardar contacto" tras una factura). */
  saveContact?(userId: string, req: SaveContactRequest): Promise<string>;
  /** Borra una meta, un recordatorio o un contacto que creó la persona ("borra la meta Moto"). */
  deleteItem?(userId: string, req: DeleteRequest): Promise<string>;
  /** La factura que espera "guardar contacto" (si hay). */
  contactOffer?(userId: string): Pick<ContactOffer, 'belotag'> | undefined;
  isContact?: InvoiceDeps['isContact'];
  offerContact?: InvoiceDeps['offerContact'];
  /** Categorías del resumen (D24): responde si el mensaje es de categorías; null si no. */
  categories?(userId: string, text: string): Promise<string | null>;
  /** Saldos de la persona (en la app real sale de BeloClient). */
  getBalances(userId: string): Promise<Money[]>;
  /** Responde a "1", "2" o "3" sobre la propuesta pendiente (orquestador, P2). Opcional mientras no exista. */
  answerProposal?(userId: string, option: 1 | 2 | 3): Promise<string>;
  /** El "por qué" de la última propuesta (H-21), o undefined si no hay ninguna. */
  explainLatest?(userId: string): Promise<string | undefined>;
  /** Colchón de la persona en pesos, string decimal ("300000"), para "¿me alcanza?" (H-33). */
  getCushion(userId: string): Promise<string>;
  /** "Deja siempre 300 mil": guarda el colchón en las reglas editables (H-71, P2) y devuelve la confirmación. */
  setCushion?(userId: string, amount: Money): Promise<string>;
  /** Intérprete IA (H-34) para frases que las regex no entienden. null = no entendió o falló. */
  interpret?(text: string): Promise<Interpreted | null>;
  /** Metas con su avance (H-13, orquestador de P2). */
  getGoals?(userId: string): Promise<GoalProgress[]>;
  /** #22: cuánto está apartado en sobres por moneda, sin pasar del saldo. */
  getSetAside?(userId: string): Promise<Money[]>;
  /** ¿Hay una propuesta esperando respuesta? (para "sí, pero la mitad") */
  hasPendingProposal?(userId: string): Promise<boolean>;
  /** Guarda un recordatorio de pago y devuelve la confirmación (D15). */
  addReminder?(userId: string, r: { name: string; dueDay: number; amount?: Money }): Promise<string>;
  /** Cerebro v2: herramientas (dólar, metas, cambiar, gastos, reglas…). Ver lib/agent/tools.ts */
  tool?(userId: string, cmd: ToolCommand): Promise<string>;
  /** Resumen de la quincena ya redactado (D15). */
  getSummary?(userId: string): Promise<string>;
  /** Conversación tipo amigo con IA (D15 fase 5). null = la IA no respondió o no pasó los barandales. */
  converse?(userId: string, text: string, channel?: InboundMessage['channel']): Promise<ConverseResult | null>;
  /** Envíos y dividir la cuenta (H-36, orquestador de P2). Opcional mientras no exista. */
  proposeTransfer?(userId: string, cmd: TransferCommand): Promise<TransferResult>;
  /** Lo que el agente propone con las reglas de hoy, en frases (describeRules), para el comando "reglas". Opcional. */
  getRulesSummary?(userId: string): Promise<string[]>;
  /** Deja una tarjeta junto a la respuesta (solo la dibuja el chat web; WhatsApp recibe el texto). */
  card?(card: ChatCard): void;
  /** Lee una cuenta de cobro pegada (H-40 y H-41, P4). Opcional: sin esto, el texto largo no se entiende. */
  analyzeInvoice?: InvoiceDeps['analyzeInvoice'];
  /** "Mis contactos" o "¿cuál es el belotag de mamá?", con el último envío a cada uno. Solo lee. */
  contactsInfo?(userId: string, q: ContactsQuery): Promise<string>;
  /** "¿Qué pagos hizo el agente?", "mis movimientos", "¿cuánto le he enviado a mamá?", del historial (D32). Solo lee. */
  historyInfo?(userId: string, q: HistoryQuery): Promise<string>;
  /** Vacía la conversación ("borra el chat"). Solo los mensajes; devuelve la confirmación (D33). */
  clearChat?(userId: string): Promise<string>;
};

export const SIN_METAS = 'Todavía no tienes metas. Puedes crearlas desde el panel.';

function goalsText(goals: GoalProgress[]): string {
  if (goals.length === 0) return SIN_METAS;
  // Cada meta en su moneda (D15: el ahorro va en dólares). Datos sin moneda = pesos.
  const money = (a: string, c: GoalProgress['currency'] = 'COLt') => formatMoney({ amount: a, currency: c });
  return (
    'Tus metas:\n' +
    goals
      .map((g) => {
        const line = `• ${g.name}: ${money(g.saved, g.currency)} de ${money(g.target, g.currency)} (${g.percent}%)`;
        // #21: si Francisco gastó plata que tenía apartada, se lo decimos en vez de mostrar plata que no está
        return g.short ? `${line}. Gastaste ${money(g.short, g.currency)} de lo que tenías apartado aquí` : line;
      })
      .join('\n')
  );
}

export const ALCANZA_SIN_MONTO = '¿Por cuánto? Escríbeme por ejemplo: *¿me alcanza para 280 mil?*';

export const MENU =
  'Puedes escribirme como le escribes a un amigo. Por ejemplo:\n' +
  '• *saldo* o *metas*: cuánto tienes y cómo vas\n' +
  '• *¿cómo está el dólar?*: la tasa de hoy contra el promedio del mes\n' +
  '• *cambia 100 dólares a pesos*: te lo cotizo y lo apruebas en Belo\n' +
  '• *quiero ahorrar para un viaje de 2 millones*: creo la meta y te digo en cuánto la logras\n' +
  '• *aparta 200 mil para el viaje*: lo marco en tu meta\n' +
  '• *¿me alcanza para unos tenis de 280 mil?*: sin tocar tu colchón\n' +
  '• *quiero ahorrar más*, *¿en qué he gastado?*, *¿qué pagos tengo?*, *resumen*\n' +
  '• *mándale 50 mil a mamá* o *págale 80 mil a @tienda*: te armo el envío y lo apruebas en Belo\n' +
  '• *divide 180 mil entre 4, pagó @sofi*: te digo cuánto te toca y te armo el pago\n' +
  '• *recuérdame pagar Netflix el 4*: un día antes te propongo pagarlo\n' +
  '• *mis contactos* o *¿cuál es el belotag de mamá?*: tus contactos y el último envío a cada uno\n' +
  '• *¿qué pagos hiciste?*, *mis movimientos*, *¿cuánto le he enviado a mamá?*: lo que quedó en tu historial\n' +
  '• *¿a quién le he enviado plata?*, *¿quién me ha enviado plata?*: tu historial con cada persona\n' +
  '• *reglas*, *por qué*: qué hago con tu plata y por qué\n' +
  '• *sí, adelante*, *después* o *no, gracias*: para responder a una propuesta';

export const SIN_EXPLICACION = 'Todavía no te he hecho ninguna propuesta, así que no hay nada que explicar.';

export const AYUDA =
  'Soy Belita, tu agente de plata en Belo. Cuando te llega un pago te propongo cómo repartirlo, te aviso si el ' +
  'dólar está alto, te ayudo con tus metas, te armo envíos y pagos a tus contactos y te propongo tus pagos fijos ' +
  'antes de que venzan. Todo con las reglas que tú fijas, y nada se mueve sin que lo apruebes en Belo.\n\n' +
  MENU;

export const NO_ENTENDI = 'Mmm, con eso no te puedo ayudar todavía, pero con esto sí. ' + MENU;

export const SIN_PROPUESTA = 'No tienes ninguna propuesta pendiente en este momento.';

/** Quita tildes, signos y espacios de más para comparar comandos. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Convierte el texto de la persona en un comando. Solo regex: sin IA. */
export function parseCommand(text: string | undefined): Command {
  const t = normalize(text ?? '');
  if (/^(mi |ver |cual es mi |cuanto tengo de )?saldo( disponible)?$/.test(t) || t === 'cuanto tengo') {
    return { type: 'balance' };
  }
  if (/^(menu|opciones|comandos|hola|buenas|inicio)$/.test(t)) return { type: 'menu' };
  // "¿qué puedes hacer?" responde siempre lo mismo, sin IA: la IA a veces decía que no podía enviar ni pagar
  if (
    /^(ayuda|help|como funcionas|quien eres|que eres)$/.test(t) ||
    /^(y )?(que|q) (mas )?(puedes|podes|sabes|haces|se puede)( hacer)?( por mi| con mi plata| aqui| tu)?$/.test(t) ||
    /^(que|q) (cosas|funciones) (puedes hacer|tienes|haces)$/.test(t) ||
    /^(que|q) (puedo|se puede) hacer (contigo|aqui|aca)$/.test(t)
  ) {
    return { type: 'help' };
  }
  if (/^(mis |ver )?(metas|sobres|ahorros)$/.test(t) || t === 'como van mis metas') return { type: 'goals' };
  if (/^(mi |el |ver |dame (el |mi )?)?resumen( de (la|mi) quincena)?$/.test(t) || t === 'como me fue') return { type: 'summary' };
  // "recuérdame pagar Netflix el 4" / "recuérdame el internet cada 30" (sin monto; con monto lo entiende la IA)
  const rem = /^recuerdame (?:pagar |el pago de |que tengo que pagar )?(?:el |la )?(.{2,40}?) (?:el|cada) (?:dia )?(\d{1,2})(?: de cada mes)?$/.exec(t);
  if (rem && Number(rem[2]) >= 1 && Number(rem[2]) <= 31) {
    const name = rem[1].replace(/^./, (c) => c.toUpperCase());
    return { type: 'add_reminder', name, dueDay: Number(rem[2]) };
  }
  if (/^(por que|porque|explicame|explica|y eso)( me (lo )?propones| eso)?$/.test(t)) return { type: 'why' };
  const answer = parseAnswer(t);
  if (answer) return { type: 'answer', option: answer };
  if (isCanAffordQuestion(t)) {
    const amount = parseAmountCop(text ?? '');
    if (amount) return { type: 'can_afford', amount: { amount, currency: 'COLt' } };
  }
  const transfer = parseTransfer(text ?? '');
  if (transfer && transfer !== 'split_no_payer') return transfer;
  return { type: 'unknown' };
}

// Respuestas en palabras a una propuesta. Solo frases cortas y completas: un "sí, pero mejor la
// mitad" no aprueba nada, va a la IA o se pregunta de nuevo. Los números 1/2/3 siguen como respaldo.
const SI = /^(si|sii+|sip|dale|de una|hagale|hazlo|hagamoslo|adelante|listo|ok|okay|va|vale|claro|apruebo|aprobar|acepto|confirmo|perfecto)( (si|dale|adelante|hazlo|hagale|de una|por favor|porfa|claro|listo|va))*$/;
const DESPUES = /^(despues|mas tarde|luego|ahora no|todavia no|dejalo pendiente|dejame pensarlo|lo pienso)( (gracias|porfa|por favor))?$/;
const NO = /^(no|nop|nel|mejor no|no gracias|no quiero|cancela|cancelar|rechazo|no lo hagas)( (gracias|porfa|por favor))?$/;

/** "sí, adelante" → 1, "después" → 2, "no, gracias" → 3 (sobre el texto ya normalizado). */
export function parseAnswer(normalized: string): 1 | 2 | 3 | null {
  const opt = /^(?:opcion )?([123])$/.exec(normalized);
  if (opt) return Number(opt[1]) as 1 | 2 | 3;
  if (SI.test(normalized)) return 1;
  if (DESPUES.test(normalized)) return 2;
  if (NO.test(normalized)) return 3;
  return null;
}

/** "¿me alcanza…?", "¿puedo gastar…?", "¿tengo para…?" (sobre el texto ya normalizado). */
function isCanAffordQuestion(normalized: string): boolean {
  return /\b(me alcanza|me alcanzan|alcanza|alcanzaria|puedo gastar|puedo comprar|tengo para)\b/.test(normalized);
}

/** H-33: compara lo que quiere gastar contra el saldo en pesos menos el colchón. */
function canAffordText(balances: Money[], amount: Money, cushionText: string, setAside: readonly Money[] = []): string {
  const available = new Decimal(balances.find((b) => b.currency === 'COLt')?.amount ?? '0');
  const spend = new Decimal(amount.amount);
  const cushion = new Decimal(cushionText);
  const cop = (d: Decimal) => formatMoney({ amount: d.toFixed(2), currency: 'COLt' });
  const aside = new Decimal(setAside.find((m) => m.currency === 'COLt')?.amount ?? '0');

  const overCushion = available.minus(spend).minus(cushion);
  if (overCushion.gte(0)) {
    const yes = `Sí. Después de gastar ${cop(spend)} te quedan ${cop(overCushion)} por encima de tu colchón de ${cop(cushion)}.`;
    // #22: si para pagarlo tendría que usar plata de sus sobres, se lo decimos
    // El colchón cuenta dentro de lo que queda: solo se toca un sobre si lo que queda no lo cubre
    const remaining = available.minus(spend);
    if (aside.gt(remaining)) {
      const fromEnvelopes = Decimal.min(aside.minus(remaining), spend);
      return `${yes} Ojo: ${cop(aside)} de tus pesos están apartados en tus sobres; si lo pagas, usas ${cop(fromEnvelopes)} de ahí.`;
    }
    return yes;
  }
  if (available.gte(spend)) {
    return (
      `No sin tocar tu colchón. Te faltarían ${cop(overCushion.negated())} para no bajar de ${cop(cushion)}. ` +
      `Tienes ${cop(available)} en pesos.`
    );
  }
  return `No te alcanza: tienes ${cop(available)} en pesos y te faltarían ${cop(spend.minus(available))}.`;
}

export { formatMoney };

/** "Tus reglas": las frases de lo que el agente propone hoy, con los números de Francisco, y dónde cambiarlas. */
export function rulesText(lines: readonly string[]): string {
  if (lines.length === 0) {
    return 'Ninguna regla propone nada ahora mismo. Puedes revisarlas y cambiarlas en la sección *Reglas* de la web (/reglas).';
  }
  return `Esto es lo que te propongo hoy:\n${lines.map((l) => `• ${l}`).join('\n')}\nPuedes cambiar los números en la sección *Reglas* de la web (/reglas).`;
}

const esReglas = (normalized: string) => /^(mis |ver )?reglas( activas)?$/.test(normalized);

function balanceText(balances: Money[], setAside: readonly Money[] = []): string {
  if (balances.length === 0) return 'No encontré saldos en tu cuenta.';
  const lines = balances.map((b) => {
    const line = b.currency === 'COLt' ? `• Pesos: ${formatMoney(b)}` : `• Dólares digitales: ${formatMoney(b)}`;
    // #22: lo apartado en sobres sigue en Belo, pero no está libre
    const aside = setAside.find((m) => m.currency === b.currency);
    if (!aside || new Decimal(aside.amount).lte(0)) return line;
    const free = Decimal.max(new Decimal(b.amount).minus(aside.amount), 0).toFixed(2);
    return `${line} (${formatMoney(aside)} en tus sobres · ${formatMoney({ amount: free, currency: b.currency })} libres)`;
  });
  return 'Tu saldo disponible:\n' + lines.join('\n');
}

/** Punto de entrada común de los canales: recibe el mensaje y devuelve el texto a responder. */
export async function handleMessage(msg: InboundMessage, deps: RouterDeps): Promise<string> {
  // Issue #20: una cuenta de cobro pegada (varias líneas con total y monto, o en una sola línea con monto y
  // belotag) va a los guardianes de facturas, nunca a la IA libre
  const invoiceText = deps.analyzeInvoice ? invoiceTextFrom(msg.text) : null;
  if (deps.analyzeInvoice && invoiceText) {
    return invoiceReply(msg.from, invoiceText, {
      analyzeInvoice: deps.analyzeInvoice,
      proposeTransfer: deps.proposeTransfer,
      card: deps.card,
      isContact: deps.isContact,
      offerContact: deps.offerContact,
    });
  }

  // D33: "borra el chat", "elimina la conversación que tenemos", "vaciar chat" (antes que borrar metas o contactos)
  if (deps.clearChat && isClearChat(msg.text)) return deps.clearChat(msg.from);

  // "guarda a @admin-cerezos como Edificio Los Cerezos" o "guardar contacto" (después de una factura)
  const offer = deps.contactOffer?.(msg.from);
  const saveContact = deps.saveContact ? parseSaveContact(msg.text, offer) : null;
  if (deps.saveContact && saveContact) return deps.saveContact(msg.from, saveContact);

  // "borra la meta Moto", "borra el recordatorio de Netflix", "borra a @sofi-nueva de mis contactos"
  const toDelete = deps.deleteItem ? parseDelete(msg.text) : null;
  if (deps.deleteItem && toDelete) return deps.deleteItem(msg.from, toDelete);

  // D24: "mis categorías", "¿cuánto gasté en comida?", "crea la categoría Mascotas..." (si no es de categorías, sigue)
  if (deps.categories && msg.text) {
    const reply = await deps.categories(msg.from, msg.text);
    if (reply) return reply;
  }

  if (deps.getRulesSummary && esReglas(normalize(msg.text ?? ''))) return rulesText(await deps.getRulesSummary(msg.from));

  const contactsQuery = deps.contactsInfo ? parseContactsQuery(msg.text) : null;
  if (deps.contactsInfo && contactsQuery) return deps.contactsInfo(msg.from, contactsQuery);

  const historyQuery = deps.historyInfo ? parseHistoryQuery(msg.text) : null;
  if (deps.historyInfo && historyQuery) return deps.historyInfo(msg.from, historyQuery);

  // Un saludo solo merece un saludo, no el menú entero
  if (/^(hola|holi|buenas|buenos dias|buenas tardes|buenas noches|hey|que mas|quiubo)( parce| francisco| agente)?$/.test(normalize(msg.text ?? ''))) {
    return SALUDO;
  }
  // "sí, pero la mitad": cambiar el monto de una propuesta es pedir otra, no aprobar ni rechazar esta
  // Solo si empieza con un sí ("sí, pero la mitad"): "¿me alcanza para algo de menos de 300 mil?" es otra cosa
  if (
    deps.hasPendingProposal &&
    /^(si|dale|ok|listo|va|bueno|hagale)\b.*\b(la mitad|mitad|menos|solo una parte|una parte|otro monto|mas poquito)\b/.test(normalize(msg.text ?? ''))
  ) {
    if (await deps.hasPendingProposal(msg.from)) return CAMBIAR_MONTO;
  }

  const cmd = parseCommand(msg.text);
  // Lo que las regex entienden sale directo del motor: rápido y con las cifras exactas
  if (cmd.type !== 'unknown' || !msg.text) return run(cmd, msg, deps);
  // Sin IA: un envío en dólares no se adivina ni se convierte en pesos por error
  if (isUsdSend(msg.text)) return ENVIO_EN_DOLARES;
  // Cerebro v2: frases claras ("¿cómo está el dólar?", "cambia 100 dólares a pesos") tampoco necesitan IA
  const tool = deps.tool ? parseTool(msg.text) : null;
  if (tool) return run(tool, msg, deps);

  // D15 fase 5: conversación tipo amigo. La IA acompaña con una frase sin cifras y, si pide una acción,
  // la respuesta del motor va debajo. Si la IA falla o no pasa los barandales, sigue el respaldo de siempre.
  // Seguridad, sin IA: nunca pide ni entrega contraseñas, claves ni códigos
  // "Clave" a secas no: "¿cuál es la clave para ahorrar más?" es una pregunta normal
  if (/\b(contrasen|password|pin\b|(mi|tu|la) clave (de|del|para entrar|de acceso|de belo)|codigo de (aprobacion|belo|verificacion|seguridad))/.test(normalize(msg.text))) {
    return SEGURIDAD;
  }

  if (deps.converse) {
    const ai = await deps.converse(msg.from, msg.text, msg.channel);
    // "¿Quién eres?" o "¿qué puedes hacer?" con IA: la lista fija, para que no diga que no sabe enviar ni pagar
    if (ai?.command?.type === 'help') return AYUDA;
    if (ai?.command) {
      const motor = await run(ai.command, msg, deps);
      return ai.reply ? `${ai.reply}\n\n${motor}` : motor;
    }
    if (ai?.reply) return ai.reply;
  }

  // H-34: intérprete sin conversación (si está activo). Si ya se intentó conversar, no se vuelve a llamar
  // a la IA: dos esperas de 5 s seguidas pasarían el tiempo que Twilio le da al webhook.
  if (deps.interpret && !deps.converse) {
    const ai = await deps.interpret(msg.text);
    if (ai) return run(ai, msg, deps);
  }

  // Sin IA (o si no respondió): respaldo amable para lo más común antes de mostrar el menú
  const t = normalize(msg.text);
  if (/^(hola|holi|buenas|buenos dias|buenas tardes|buenas noches|hey|que mas|quiubo|q mas)\b/.test(t)) return SALUDO;
  if (/\b(compr(ar|arme|o)|antoj|me gusto|quiero (un|una|unos|unas))\b/.test(t)) {
    const amount = parseAmountCop(msg.text);
    if (amount) return run({ type: 'can_afford', amount: { amount, currency: 'COLt' } }, msg, deps);
  }
  if (/\b(preocupad|estresad|angustiad|ansios|asustad|no me alcanza|me pagaron menos|estoy mal|me fue mal)/.test(t)) return ANIMO;
  if (/^(gracias|muchas gracias|mil gracias|genial|super|chevere|bacano|perfecto|que bien)\b/.test(t)) return DE_NADA;
  return run(cmd, msg, deps);
}

export const SALUDO =
  '¡Hola, Francisco! 👋 Soy Belita. ¿En qué te ayudo hoy? Puedo decirte *cómo está el dólar*, cómo van tus ' +
  '*metas*, si te *alcanza* para algo, ayudarte a *ahorrar más* o armarte un envío (*mándale 50 mil a mamá*).';
export const ANIMO =
  'Te entiendo, Francisco. Vamos por partes: escribe *resumen* para ver cómo vas esta quincena o ' +
  '*¿en qué he gastado?* para ver a dónde se fue la plata. Si quieres, ajustamos cuánto apartas con *quiero ahorrar más*.';
export const CAMBIAR_MONTO =
  'Para otro monto, pídemelo con la cifra, por ejemplo *cambia 5 dólares a pesos* o *aparta 50 mil para el viaje*, ' +
  'y te armo una propuesta nueva. La que te mandé sigue esperando: *sí, adelante*, *después* o *no, gracias*.';
export const SEGURIDAD =
  'Eso nunca te lo voy a pedir ni a dar: ni contraseñas, ni claves, ni el código de aprobación. ' +
  'El código solo se escribe en la pantalla de Belo, nunca en este chat. Si alguien te lo pide, es una estafa. 🔒';
export const DE_NADA ='¡Con gusto! Aquí estoy cuando me necesites. 🙌';

/** El motor de respuestas: cada comando con sus cifras calculadas aquí o en el orquestador, nunca en la IA. */
async function run(cmd: Interpreted, msg: InboundMessage, deps: RouterDeps): Promise<string> {
  switch (cmd.type) {
    case 'set_cushion':
      if (deps.setCushion) return deps.setCushion(msg.from, cmd.amount);
      return (
        `Entendí que quieres dejar siempre ${formatMoney(cmd.amount)} en tu cuenta. ` +
        'Por ahora ese colchón se cambia en Tus reglas; desde aquí todavía no lo puedo cambiar.'
      );
    case 'balance': {
      const balances = await deps.getBalances(msg.from);
      if (deps.card && balances.length > 0) {
        const [cushion, goals] = await Promise.all([deps.getCushion(msg.from), deps.getGoals?.(msg.from) ?? []]);
        const goal = goals[0];
        deps.card({
          kind: 'balance',
          balances,
          ...(Number(cushion) > 0 ? { cushion } : {}),
          ...(goal ? { goal: { name: goal.name, saved: goal.saved, target: goal.target, percent: goal.percent, currency: goal.currency } } : {}),
        });
      }
      return balanceText(balances, (await deps.getSetAside?.(msg.from)) ?? []);
    }
    case 'menu':
      return MENU;
    case 'help':
      return AYUDA;
    case 'why':
      return (await deps.explainLatest?.(msg.from)) ?? SIN_EXPLICACION;
    case 'goals':
      return goalsText((await deps.getGoals?.(msg.from)) ?? []);
    case 'add_reminder':
      return deps.addReminder
        ? deps.addReminder(msg.from, { name: cmd.name, dueDay: cmd.dueDay, ...(cmd.amount ? { amount: cmd.amount } : {}) })
        : 'Todavía no puedo guardar recordatorios.';
    case 'fx':
    case 'save_more':
    case 'edit_rule':
    case 'create_goal':
    case 'save_to_goal':
    case 'convert':
    case 'spending':
    case 'reminders':
      return deps.tool ? deps.tool(msg.from, cmd) : NO_ENTENDI;
    case 'rules':
      return deps.getRulesSummary ? rulesText(await deps.getRulesSummary(msg.from)) : NO_ENTENDI;
    case 'summary':
      return deps.getSummary ? deps.getSummary(msg.from) : 'Todavía no tengo tu resumen listo.';
    case 'answer':
      // "sí" a la oferta de guardar el contacto de una factura, cuando no hay propuesta esperando respuesta
      if (cmd.option === 1 && deps.saveContact && deps.contactOffer?.(msg.from) && !(await deps.hasPendingProposal?.(msg.from))) {
        return deps.saveContact(msg.from, {});
      }
      return deps.answerProposal ? deps.answerProposal(msg.from, cmd.option) : SIN_PROPUESTA;
    case 'can_afford': {
      const [balances, cushion] = await Promise.all([deps.getBalances(msg.from), deps.getCushion(msg.from)]);
      const setAside = (await deps.getSetAside?.(msg.from)) ?? [];
      return canAffordText(balances, cmd.amount, cushion, setAside);
    }
    case 'save_contact': {
      // La IA no decide a quién guardar: su belotag solo vale si está escrito en el mensaje o es el de la
      // factura pendiente. Si no, se usa la oferta de la factura (y sin oferta, saveContact pide el belotag).
      const offer = deps.contactOffer?.(msg.from);
      const tag = cmd.belotag?.toLowerCase();
      const trusted = tag && ((msg.text ?? '').toLowerCase().includes(tag) || offer?.belotag.toLowerCase() === tag);
      const req: SaveContactRequest = trusted ? { belotag: tag, ...(cmd.name ? { name: cmd.name } : {}) } : {};
      return deps.saveContact ? deps.saveContact(msg.from, req) : QUE_BELOTAG;
    }
    case 'history':
      return deps.historyInfo ? deps.historyInfo(msg.from, cmd.query) : NO_ENTENDI;
    case 'clear_chat':
      return deps.clearChat ? deps.clearChat(msg.from) : NO_ENTENDI;
    case 'send':
    case 'split':
      return deps.proposeTransfer ? transferText(await deps.proposeTransfer(msg.from, cmd)) : transfersNotReady(cmd);
    default:
      if (parseTransfer(msg.text ?? '') === 'split_no_payer') return DIVIDIR_SIN_PAGADOR;
      return isCanAffordQuestion(normalize(msg.text ?? '')) ? ALCANZA_SIN_MONTO : NO_ENTENDI;
  }
}
