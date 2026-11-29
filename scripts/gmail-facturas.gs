/**
 * Facturas por correo con Gmail (sin servicio de correo entrante): Google Apps Script que revisa el Gmail
 * de Laura cada minuto y manda las facturas nuevas a /api/correo de la app.
 *
 * Qué manda: correos sin leer de los últimos 2 días cuyo asunto diga "factura" o "cuenta de cobro", o que
 * tengan la etiqueta "belita". Va el PDF o la foto adjunta (o el texto del correo si no trae adjunto).
 * La app lee la factura con IA, la pasa por los guardianes y le responde a Laura por el chat y WhatsApp.
 *
 * Cómo instalarlo (una vez):
 * 1. https://script.google.com → Nuevo proyecto → pegar este archivo completo en Código.gs → Guardar.
 * 2. Configuración del proyecto (engranaje) → Propiedades de la secuencia de comandos → agregar:
 *      CORREO_URL            = https://banca-agentica-sandy.vercel.app/api/correo
 *      CORREO_WEBHOOK_SECRET = la misma clave que está en Vercel (nunca en el repo)
 * 3. En el editor, elegir la función `configurar` → Ejecutar → aceptar los permisos de Gmail.
 *    Eso crea el activador de cada minuto. `revisarFacturas` se puede ejecutar a mano para probar.
 * FRANCISCO_EMAIL (o LAURA_EMAIL) en Vercel debe ser el Gmail donde corre este script (lo manda como remitente).
 */

const ETIQUETA_LISTA = 'belita-procesada';
// Solo los sin leer: lo que la app recibe bien se marca leído; si falla, se reintenta al minuto siguiente
const BUSQUEDA = 'is:unread newer_than:2d (subject:factura OR subject:"cuenta de cobro" OR label:belita)';
const TIPOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const MAX_BYTES = 4 * 1024 * 1024; // el mismo tope que la app

function configurar() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'revisarFacturas')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('revisarFacturas').timeBased().everyMinutes(1).create();
  GmailApp.getUserLabelByName(ETIQUETA_LISTA) || GmailApp.createLabel(ETIQUETA_LISTA);
  revisarFacturas();
}

function revisarFacturas() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('CORREO_URL');
  const secret = props.getProperty('CORREO_WEBHOOK_SECRET');
  if (!url || !secret) throw new Error('Faltan CORREO_URL o CORREO_WEBHOOK_SECRET en las propiedades del script');

  const lista = GmailApp.getUserLabelByName(ETIQUETA_LISTA) || GmailApp.createLabel(ETIQUETA_LISTA);
  const yo = Session.getEffectiveUser().getEmail();

  GmailApp.search(BUSQUEDA, 0, 5).forEach((hilo) => {
    hilo.getMessages()
      .filter((m) => m.isUnread())
      .forEach((m) => {
        const adjuntos = m
          .getAttachments()
          .filter((a) => TIPOS.indexOf(a.getContentType()) >= 0 && a.getSize() <= MAX_BYTES)
          .slice(0, 1)
          .map((a) => ({
            filename: a.getName(),
            contentType: a.getContentType(),
            content: Utilities.base64Encode(a.getBytes()),
          }));
        const res = UrlFetchApp.fetch(url, {
          method: 'post',
          contentType: 'application/json',
          headers: { 'x-correo-token': secret },
          muteHttpExceptions: true,
          payload: JSON.stringify({
            id: m.getId(),
            from: yo, // el buzón de Francisco: la app solo atiende FRANCISCO_EMAIL
            subject: m.getSubject(),
            text: m.getPlainBody().slice(0, 20000),
            attachments: adjuntos,
          }),
        });
        const codigo = res.getResponseCode();
        if (codigo === 200) {
          m.markRead();
          hilo.addLabel(lista); // marca visible en Gmail de que Belita ya la leyó
        } else {
          console.warn('La app respondió ' + codigo + ' para "' + m.getSubject() + '": ' + res.getContentText().slice(0, 200));
        }
      });
  });
}
