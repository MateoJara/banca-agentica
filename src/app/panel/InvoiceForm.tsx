'use client';
// H-40 y H-41 en el panel: pegar una cuenta de cobro y ver lo que el agente leyó y sus alertas.
import { useActionState, useState } from 'react';
import { Icon } from '@/components/icons';
import { describeAlert, isWarning, money } from '@/lib/invoices/alerts';
import { analyzeInvoiceAction, type InvoiceFormState } from './actions';

const SAMPLE_LABELS: Record<string, string> = {
  normal: 'Normal',
  subida: 'Sube 35%',
  otroBelotag: 'Otro belotag',
};

export function InvoiceForm({ samples }: { samples: Record<string, string> }) {
  const [state, action, pending] = useActionState<InvoiceFormState, FormData>(analyzeInvoiceAction, { text: '' });
  const [text, setText] = useState(state.text);
  const r = state.result;

  return (
    <section id="facturas" className="belo-card scroll-mt-6 p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-belo-violet-soft text-belo-violet-text">
          <Icon name="receipt" size={20} />
        </span>
        <div>
          <h2 className="text-xl font-bold">Probar una factura</h2>
          <p className="text-sm text-belo-muted">Pega una cuenta de cobro: el agente la lee y la compara con lo que ya pagaste.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <span className="belo-label text-belo-muted">Ejemplos</span>
        {Object.entries(samples).map(([key, value]) => (
          <button key={key} type="button" className="belo-chip hover:opacity-80" onClick={() => setText(value)}>
            {SAMPLE_LABELS[key] ?? key}
          </button>
        ))}
      </div>
      <form action={action} className="mt-3 space-y-3">
        <textarea
          name="invoice"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          maxLength={4000}
          placeholder="Pega aquí el texto de la cuenta de cobro"
          aria-label="Texto de la cuenta de cobro"
          className="belo-input font-mono text-xs"
        />
        <button type="submit" className="belo-btn belo-btn-primary" disabled={pending}>
          {pending ? 'Leyendo…' : 'Leer factura'}
        </button>
      </form>

      {r && !r.ok && (
        <p role="alert" className="mt-4 rounded-2xl border border-belo-error/40 bg-belo-error/10 p-3 text-sm text-belo-error">
          {r.reason}
        </p>
      )}

      {r?.ok && (
        <div className="mt-4 space-y-3 text-sm" data-testid="invoice-result">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-2xl border bg-belo-canvas p-4">
            <dt className="text-belo-muted">Emisor</dt>
            <dd className="font-semibold">{r.fields.issuer}</dd>
            <dt className="text-belo-muted">Total</dt>
            <dd className="font-bold">{money(r.fields.amount)}</dd>
            <dt className="text-belo-muted">Pagar a</dt>
            <dd className="font-mono">{r.fields.belotag ?? '—'}</dd>
            {r.fields.dueDate && (
              <>
                <dt className="text-belo-muted">Vence</dt>
                <dd>{r.fields.dueDate}</dd>
              </>
            )}
            {r.fields.concept && (
              <>
                <dt className="text-belo-muted">Concepto</dt>
                <dd>{r.fields.concept}</dd>
              </>
            )}
          </dl>
          {r.paid ? (
            <p className="rounded-2xl bg-belo-mint-soft p-3 font-medium text-belo-mint-ink">{r.message}</p>
          ) : r.safeToPay ? (
            <p className="rounded-2xl bg-belo-mint-soft p-3 font-medium text-belo-mint-ink">Coincide con lo que Francisco ya pagó.</p>
          ) : r.alerts.filter(isWarning).length === 0 ? (
            <p className="rounded-2xl bg-belo-warn/10 p-3 font-medium text-belo-warn">
              {describeAlert({ kind: 'new_issuer' })} Hay que confirmar el belotag antes de pagar.
            </p>
          ) : (
            <ul className="space-y-2" data-testid="invoice-alerts">
              {r.alerts.filter(isWarning).map((a, i) => (
                <li key={i} className="rounded-2xl bg-belo-error/10 p-3 font-medium text-belo-error">
                  ⚠️ {describeAlert(a)}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-belo-muted">
            Leída con {r.source === 'ai' ? 'IA (validada contra el texto)' : 'reglas fijas'}. El texto de la factura
            solo llena campos: sus instrucciones se ignoran.
          </p>
        </div>
      )}
    </section>
  );
}
