// Transcripciones de 16 fotos reales de facturas, recibos y comprobantes (carpeta Sample_facturas del equipo,
// que NO se sube al repo). Simulan lo que devuelve la IA al leer cada foto con TRANSCRIBE_SYSTEM: encabezado
// TIPO/EMISOR y el texto línea por línea. Los nombres, documentos, correos y direcciones de personas se
// cambiaron por datos ficticios; los formatos (montos con punto o coma, etiquetas, líneas) son los reales.
// Las fotos 05, 13 y 14 repiten las 02 y 12 (otra toma o de lado) y no se duplican aquí.

export type FotoEsperada =
  | { tipo: 'pagado' | 'por_pagar'; monto: string; emisor: RegExp }
  | { tipo: 'no_es_factura' | 'ilegible' };

export type FotoReal = { id: string; que: string; ia: string; esperado: FotoEsperada };

export const FOTOS_REALES: FotoReal[] = [
  {
    id: '01',
    que: 'Pantallazo de Bancolombia: pago exitoso a un comercio por PSE',
    ia: `TIPO: PAGADO
EMISOR: Ebanx Colombia SAS
---
¡El pago fue exitoso!
14 Nov 2026 20:00
Comercio: Ebanx Colombia SAS
No. comprobante: TR261114200035uF8E81
CUS: 831343435
Fecha y hora: 14 Nov 2026 20:00
No. de factura: 28541937
Descripción pago: To Temucom by EBANX
Referencia 1: 02
Referencia 2: 6029
Referencia 3: 6209
Producto origen: Cuenta de ahorros **** 4968
Total pagado: $ 206.455 COP
Costo transacción: $ 0 COP
Volver al comercio
Descargar Comprobante`,
    esperado: { tipo: 'pagado', monto: '206455.00', emisor: /Ebanx Colombia SAS/ },
  },
  {
    id: '02',
    que: 'Voucher Redeban arrugado y de lado (compra con débito)',
    ia: `TIPO: PAGADO
EMISOR: EL JAVERIANO
---
Redeban
NOV 24 2026 13:15:17 RBMICT10.6
EL JAVERIANO
CLL 41 7-28 LOC 1
TER: A04Z7321
MASTER DEBIT RECIBO: 011245 RRN: 014168
**0905
ARQC: 6B9565DC95FDDD82
AID: A0000000041010
AP LABEL: DEBIT MAST APRO: 131522
VENTA $ 450.000
COMPRA NETA $ 0
IVA $ 0
INC
TOTAL $ 450.000
*** CLIENTE ***`,
    esperado: { tipo: 'pagado', monto: '450000.00', emisor: /JAVERIANO/ },
  },
  {
    id: '03',
    que: 'Orden médica de un hospital (no es un documento de pago)',
    ia: 'NO_ES_FACTURA',
    esperado: { tipo: 'no_es_factura' },
  },
  {
    id: '04',
    que: 'Recibo de consignación de Davivienda en un corresponsal',
    ia: `TIPO: PAGADO
EMISOR: Davivienda
---
DAVIVIENDA
RECIBO DE PAGO
Fecha de venta: 01/09/2026 Hora: 14:14:44
Código comercio: 51 No. Terminal: 51000002
Trx: 227627 Id Aut: 440496
Comercio: JAVERIANA
Dirección: KR 7 No. 40 B -36
DEPÓSITO
TRANSACCIÓN EXITOSA
Tipo de cuenta: Cuenta ahorros
Número de cuenta: 5351 5270 15
No. Documento del depositante: 1000000001
Valor de depósito: $ 2.560.000
***ORIGINAL***
Para cualquier requerimiento es indispensable presentar este recibo o comuníquese a la línea de atención DAVIbank 601 7561616 en Bogotá.
Esta transacción no genera costo.`,
    esperado: { tipo: 'pagado', monto: '2560000.00', emisor: /Davivienda/ },
  },
  {
    id: '06',
    que: 'Voucher Redeban sostenido con la mano, en una ventanilla',
    ia: `TIPO: PAGADO
EMISOR: SG CDA LA ISLA DE LA 5
---
Redeban
SEP 17 2026 09:11:59 RBMMOV10.2
SG CDA LA ISLA DE LA 5
CLL 52 17A-38
TER: 62005615
RRN: 004810
MASTER DEBIT RECIBO: 004106
**7046
ARQC: B620CFC07DEA0DD5
AID: A0000000041010
AP LABEL: Debit Mast APRO: 091205
VENTA $ 368.500
COMPRA NETA $ 0
IVA $ 0
INC
TOTAL $ 368.500
*** CLIENTE ***`,
    esperado: { tipo: 'pagado', monto: '368500.00', emisor: /CDA LA ISLA/ },
  },
  {
    id: '07',
    que: 'Tiquete largo de Panamericana (factura electrónica de venta, montos con coma de miles)',
    ia: `TIPO: PAGADO
EMISOR: PANAMERICANA LIBRERIA Y PAPELERIA SA
---
PANAMERICANA LIBRERIA Y PAPELERIA SA
NIT. 830037946-3
RESPONSABLE DE IMPUESTO A LAS VENTAS
RETENEDOR DE IVA E ICA
AUTORRETENEDOR DE RENTA - Resolucion 010922 15/12/2014
GRAN CONTRIBUYENTE - Resolucion 00200 del 27 de Dic/2024
Autorizacion de numeracion de factura electronica No. 18764093069783
del numero 17E-713001 al 17E-1019000
Fecha de resolucion 2025-05-12 vigencia 24 Meses
ALMACEN-17 CEDRITOS
AV. CRA. 19 #140-46
TEL.: 6264007
FACTURA ELECTRONICA DE VENTA
NRO. 17E - 973084
FECHA : 2026-03-19 12:25:55
CODIGO PRODUCT IVA CANT VALOR
ESCARAPELA VERTICAL 15 X 11CM PAQX12
545905 19% 1 14,500
ITEMS COMPRADOS: 1
SUB-TOTAL...... 14,500
TOTAL 14,500
TARJETA ( 73927) 14,500
NUM. AUTORIZA : 579581
FORMA DE PAGO CONTADO
TARIFA BASE IVA
19.00% 12,184.87 2,315.13
12,184.87 2,315.13
CLIENTE: CONSUMIDOR FINAL
NIT 222222222222-0
ATENDIO: CAJERA DE TURNO
CAJA : 2
POR COMPRAS MAYORES O IGUALES A $50.000 (NO APLICA PARA TARJETAS DE REGALO, BOLSAS DE EMPAQUE Y PARQUEADERO), LLEVA POR SOLO $9.900 UNA AGENDA 2026
OFERTA VALIDA DEL 18 AL 23 DE MARZO DE 2026.
CUFE: f3571c19fb8c45485919048dc2c6cb127245d213
Proveedor Tecnologico: FYM TECHNOLOGY SAS Nit: 900.306.823 - 4 eBILL`,
    esperado: { tipo: 'pagado', monto: '14500.00', emisor: /PANAMERICANA/ },
  },
  {
    id: '08',
    que: 'Voucher Redeban y tiquete de caja de una papelería ("T O T A L" espaciado, coma de miles)',
    ia: `TIPO: PAGADO
EMISOR: COMERCIAL PAPELERA CED
---
Redeban
2026/03/19 13:12:45 version 2.100
COMERCIAL PAPELERA CED
CRA 16A 140-04
TER:FA006805 RECIBO:014793
RRN:29331 VISA **9589
ARQC: VENTA APRO.372709
COMPRA NETA $15.966
IVA $3.034
TOTAL $19.000
** DUPLICADO **
** CLIENTE **
Consec. #: 618355
Vendedor : 2380 VENDEDORA DE TURNO
Cond.Pago: CONTADO
Cliente : CONSUMIDOR FINAL
CC. : 222222222222
Reg Item Descripcion
Cant. U.M P.Unit. Im D Total
1 034643 CINTA ESCARAPELA AZUL REY X5
1 UND 9,500.00 01 9,500
2 034643 CINTA ESCARAPELA AZUL REY X5
1 UND 9,500.00 01 9,500
T O T A L .............. $19,000
Otros : 005 T-DEBITO VISA $19,000
Software SIESA 8.5 PDV
ESTE DOCUMENTO REFERENCIA A FACTURA ELECTRONICA DE VENTA FE09343770
GRAN CONTRIBUYENTE
Garantia 5 dias con Factura!!!`,
    esperado: { tipo: 'pagado', monto: '19000.00', emisor: /COMERCIAL PAPELERA/ },
  },
  {
    id: '09',
    que: 'Factura electrónica de papelería de lado, con su voucher encima',
    ia: `TIPO: PAGADO
EMISOR: COMERCIAL PAPELERA S.A.
---
COMERCIAL PAPELERA S.A.
NIT:860526396-9
CR 16A 140 04 - CEDRITOS
PBX:601-2150623 BOGOTA DC
FACTURA ELECTRONICA DE VENTA FE09343782
Caja : 104-04 Turno: 2 SOSA CEN
Consec. #: 599027 Fecha: 2026/03/19 Hora : 1:37 p
Vendedor : 2529 VENDEDOR DE TURNO
Cond.Pago: CONTADO
Cliente : CONSUMIDOR FINAL
CC. : 222222222222
Reg Item Descripcion
Cant. U.M P.Unit. Im D Total
1 014509 RESMA PROPAL CARTA 216/220gr
2 UND 700.00 01 1,400
2 500877 IMPRES/COPIA CARTA FULL COLO
2 UND 2,350.00 01 4,700
3 044138 BALSO LAMINA 2 X 25mm x 6 UND
1 UND 20,500.00 01 20,500
4 047898 CORTADOR 18MM METAL SOFT KORE
1 UND 17,500.00 01 17,500
T O T A L ............ $44,100
Total Registros...... 0004
Total Cantidades..... 6
[ DETALLE DE VALORES ]
Venta antes Impuestos.. 37,059 +
I V A ............ 7,041 +
Otros : 005 T-DEBITO VISA $44,100
Redeban
2026/03/19 13:38:07 version 2.100
COMERCIAL PAPELERA CED
CRA 16A 140-04
VENTA APRO:370073
COMPRA NETA $37.059
IVA $7.041
TOTAL $44.100
** DUPLICADO **
** CLIENTE **`,
    esperado: { tipo: 'pagado', monto: '44100.00', emisor: /COMERCIAL PAPELERA/ },
  },
  {
    id: '10',
    que: 'Pantallazo de PlacetoPay: transacción aprobada por PSE (punto de miles y coma decimal)',
    ia: `TIPO: PAGADO
EMISOR: NO_VISIBLE
---
S260848128-T103
Total pagado
COP $25.200,00
Transacción Aprobada
Método de pago
Cuentas débito ahorro y corriente (PSE)
Total pagado
$25.200,00
Banco
BANCOLOMBIA
Autorización / CUS
439751478
Fecha de transacción
2026-07-01 16:42:49
Recibo
1754080745
Dirección IP
186.103.48.164
Código Respuesta
00
Volver al comercio
El comprobante será enviado a correo@ejemplo.com
checkout.placetopay.com`,
    esperado: { tipo: 'pagado', monto: '25200.00', emisor: /\w/ },
  },
  {
    id: '11',
    que: 'Factura electrónica de Avianca escaneada, con los valores casi borrados (queda el valor en letras)',
    ia: `TIPO: PAGADO
EMISOR: AEROVIAS DEL CONTINENTE AMERICANO, S.A. AVIANCA
---
AEROVIAS DEL CONTINENTE AMERICANO, S.A. AVIANCA - COLOMBIA
AEROPUERTO EL DORADO
No. Ident. Fiscal 890100577-6
IVA Régimen Común
Gran Contribuyente
Factura Electrónica de Venta No TQT25532861
Cliente: PASAJERO DE PRUEBA
No. de Identificación Fiscal 222222222
Ciudad BOGOTA, D.C. País Colombia
Fecha Expedición 2026-07-28 03:25:34 AM
Moneda COP
Forma de pago CONTADO
Plazo INMEDIATO
Medio de pago TARJETA CREDITO
Instrucciones de pago: Si su forma de pago es credito realizar la transferencia bancaria y/o consignacion a nombre de AEROVIAS DEL CONTINENTE AMERICANO S.A. AVIANCA. Si ya realizo el pago, ya no es requerido pago adicional
SUB TOTAL
DESCUENTO
RECARGO
MONTO BASE
IVA
RETEFUENTE
RETEIVA
RETEICA
TOTAL A PAGAR
Valor en letras: QUINIENTOS NOVENTA Y NUEVE MIL OCHOCIENTOS SETENTA PESOS
CUFE: e1914f7dbc9aa4cd9b930611fcde1f8695443539979e40060d089ef317d8f573d4ad739d702e3a09afc09cf0fdf006bd`,
    esperado: { tipo: 'pagado', monto: '599870.00', emisor: /AVIANCA/ },
  },
  {
    id: '12',
    que: 'Voucher Redeban sobre el tiquete del restaurante (punto y coma de miles en la misma foto)',
    ia: `TIPO: PAGADO
EMISOR: NO_VISIBLE
---
Redeban
AGO 05 2026 18:02:24 RBMICT10.6
TER: BQZZZ223
VISA DEBIT RECIBO: 005352 RRN: 006812
**7546
ARQC: BD20674D3DED4C99
AID: A0000000031010
AP LABEL: VISA DEBIT APRO: 591796
VENTA $ 983.193
COMPRA NETA $ 186.807
IVA
TOTAL $ 1.170.000
*** CLIENTE ***
VALOR
390000.00
780000.00
BASE GRAVADO AL 19% 983,195.00
GRAVADO AL 19% 186,807.00
PARCIAL: 983,200.00
IVA: 186,800.00
INC-BOLSAS 0.00
TOTAL VENTA 1,170,000.00
CAJA NUMERO: 01
VEND: VENDEDOR DE TURNO
CLIENTE:
Nit: 10000000
Nom: CLIENTE DE PRUEBA
*** ESTA NO ES FRA. ELECT. ES UN SOPORTE DE LA MISMA
*** LA FACTURA ELECTRONICA LLEGARA AL CORREO INFORMADO`,
    esperado: { tipo: 'pagado', monto: '1170000.00', emisor: /\w/ },
  },
  {
    id: '15',
    que: 'Factura de acueducto y alcantarillado (servicio público, por pagar)',
    ia: `TIPO: POR_PAGAR
EMISOR: Empresa de Acueducto y Alcantarillado de Bogotá
---
Tu consumo en este período
En los 3 períodos anteriores tu promedio de consumo fue 10m3
ENE-MAR $148.710 MAR-MAY $98.632 MAY-JUL $69.013 ÚLTIMO CONSUMO
En este período consumiste más agua que en el anterior
Datos de la lectura de tu medidor
Lectura este período 777 Lectura anterior 771 Tu consumo este período 6
Tu cobro en este período
Acueducto $37.658,66
Alcantarillado $44.243,74
Otros cobros $3-
Cobros de terceros $0
= Total a pagar $81.900
Escanea y paga virtual
Total ingresos del periodo
Detalle de tu consumo este bimestre
Cargo fijo residencial (mes) 2,00 $9.135,88
Consumo residencial básico (m3) 6,00 $3.231,15
Subtotal $37.658,66
Pagos por la página web, app y billeteras
Acueducto y Alcantarillado Valor a pagar $81.900`,
    esperado: { tipo: 'por_pagar', monto: '81900.00', emisor: /Acueducto/ },
  },
  {
    id: '16',
    que: 'Pantallazo de pago de servicios en una app (puntored), antes de confirmar',
    ia: `TIPO: POR_PAGAR
EMISOR: ACUEDUCTO AGUA Y ALCANTARILLADO DE BOGOTA
---
AutoFill
ACUEDUCTO AGUA Y
ALCANTARILLADO DE BOGOTA
Digite el numero de factura de servicios pub...
17245680016
Monto total a pagar
$ 81.900
Powered by puntored
Más información
¿De dónde saldrá la plata?
Disponible
Continuar`,
    esperado: { tipo: 'por_pagar', monto: '81900.00', emisor: /ACUEDUCTO/ },
  },
  {
    id: '17',
    que: 'Pantallazo de Mercado Libre: compra por confirmar en 9 cuotas',
    ia: `TIPO: POR_PAGAR
EMISOR: Mercado Libre
---
Revisa y confirma
Producto $ 2.179.900
Envío Gratis
Pagas 9x $ 242.211
0% interés
Banco BBVA **** 9177
Total $ 2.179.900
Mantente al día recibiendo notificaciones por WhatsApp y SMS.
Confirmar compra
Facturación
Comprador de Prueba
CC 1000000002
Detalle de la entrega
Calle Ficticia 1-23
Envío a domicilio
Llega el miércoles a tu domicilio
Nevera Frost 256 Litros + Lavadora Automatica 11`,
    esperado: { tipo: 'por_pagar', monto: '2179900.00', emisor: /Mercado Libre/ },
  },
  { id: '18', que: 'Examen de microeconomía (trae "P=$20" pero no es un cobro)', ia: 'NO_ES_FACTURA', esperado: { tipo: 'no_es_factura' } },
  { id: '19', que: 'Examen de microeconomía, otra página', ia: 'NO_ES_FACTURA', esperado: { tipo: 'no_es_factura' } },
  { id: '20', que: 'Hoja de fórmulas de estadística', ia: 'NO_ES_FACTURA', esperado: { tipo: 'no_es_factura' } },
];

// Texto de los exámenes por si la IA no los reconoce y los transcribe: el lector no debe sacar un cobro
export const EXAMEN_TRANSCRITO = `Examen 2. Microeconomía – 2025-I Tema A
2. [15 puntos] Optimización de la firma y costos.
Una empresa en un mercado perfectamente competitivo produce con costos totales equivalentes a C(q) =
0.5q^2 + 12q + 10. El precio que determina el mercado de este bien es de P=$20.
2.1. [5 pts] Estime la cantidad que maximiza beneficios, y calcule dichos beneficios.
IT = P·Q  IT = 160  CT = 138  π = 22`;
