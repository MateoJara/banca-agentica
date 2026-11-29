// Tipos de facturas (H-40, H-41). Viven aquí mientras no haga falta compartirlos: si otro módulo
// los necesita, se pasan a src/contratos con un issue `contrato` (P1).
import type { Money } from '@/contratos';

// Lo que se lee de una cuenta de cobro. Montos como string decimal, nunca number.
export type InvoiceFields = {
  issuer: string; // quién cobra, como aparece en la factura
  belotag?: string; // a dónde pide que se pague: "@conexion-hogar"
  amount: Money; // total a pagar
  dueDate?: string; // fecha límite, como la escribe la factura
  concept?: string;
  reference?: string;
};

export type ExtractResult =
  | {
      ok: true;
      fields: InvoiceFields;
      source: 'rules' | 'ai';
      belotagsFound: string[];
      // por_pagar: una cuenta o factura pendiente. pagado: un comprobante de algo que ya se pagó
      status: 'por_pagar' | 'pagado';
    }
  | { ok: false; reason: string };

// Factura ya pagada (historial con el que se compara)
export type PastInvoice = {
  issuer: string;
  belotag: string;
  amount: Money;
  paidAt: string; // ISO 8601
};

// Alertas de los guardianes (H-41)
export type InvoiceAlert =
  | { kind: 'amount_jump'; previous: Money; current: Money; percent: string } // percent: "35.00"
  | { kind: 'belotag_changed'; expected: string; received: string }
  | { kind: 'missing_belotag' }
  | { kind: 'multiple_belotags'; found: string[] } // la factura nombra más de uno: no se elige solo
  | { kind: 'new_issuer' };
