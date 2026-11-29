// H-20 Pantalla que imita la aprobación de Belo (link + código por correo) para el mock.
// En Belo real esta pantalla es de Belo; aquí solo existe para la demo. Layout de
// Mockups estilo/aprobar_operaci_n_seguridad_belo.
import Decimal from 'decimal.js';
import Link from 'next/link';
import { RULE_LABEL } from '@/app/panel/bitacora';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { formatMoney } from '@/lib/agent';
import { approvalMailConfig, approvalMailStatus, maskEmail } from '@/lib/agent/approval-mail';
import { getBelo, getBeloMock } from '@/lib/belo';
import { compareYields } from '@/lib/engine/yield';
import { withApprovalState } from './state';
import { getOrchestrator, franciscoRules } from '@/lib/orchestrator';
import { nowIso } from '@/lib/watcher/clock';
import { envelopeFor } from '@/lib/engine/goals';
import { approveAction, cancelAction, resendCodeAction } from './actions';
import { ApproveForm } from './ApproveForm';
import { CancelButton } from './cancel-button';
import { Countdown } from './countdown';
import { beloSteps, destinationText, operationLabel, secondsLeft as secondsUntil, showsEnvelope } from './view';

export const dynamic = 'force-dynamic';

const STATUS_TEXT: Record<string, string> = {
  awaiting_approval: 'En espera',
  pending: 'Procesando',
  success: 'Aprobada y completada',
  failed: 'No se pudo completar',
  expired: 'Vencida',
  rejected: 'Cancelada',
};

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="belo-sky min-h-dvh font-sans">
      <div className="px-3 pt-3 sm:px-5 sm:pt-4">
        <SiteNav />
      </div>
      <main className="mx-auto max-w-md px-3 py-5 sm:px-5 sm:py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}

export default async function AprobarPage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ error?: string; ok?: string; resent?: string }>;
}) {
  const { ref } = await params;
  const { error, resent } = await searchParams;

  const view = await withApprovalState(ref, async () => {
    const found = getOrchestrator().findByRef(ref);
    if (!found) return null;
    // H-14: tasas de hoy para comparar pesos y dólares (si Belo no responde, no se muestra)
    const balances = await getBelo()
      .getBalances(found.proposal.userId)
      .catch(() => []);
    const rates = Object.fromEntries(balances.map((b) => [b.currency, b.yield.rate]));
    return {
      ...found,
      yields: found.proposal.to?.currency === 'USDT' ? compareYields(found.proposal.amount, rates) : null,
      code: found.operation.status === 'awaiting_approval' ? getBeloMock().getApprovalCode(ref) : undefined,
      // Francisco de WhatsApp: si el código salió por correo, aquí no se muestra (si falló, sí)
      mailedTo: approvalMailStatus(ref) === 'sent' ? approvalMailConfig()?.to : undefined,
      secondsLeft: secondsUntil(found.proposal.expiresAt, nowIso()),
      // Sobre o meta al que va lo apartado (D12), si la propuesta lo tiene
      envelope: !showsEnvelope(found.proposal)
          ? undefined
          : found.proposal.envelopes?.length
            ? // Reparto del pago: los sobres que reciben (impuestos y ahorro)
              found.proposal.envelopes
                .map((c) => getOrchestrator().envelopes(found.proposal.userId).find((e) => e.id === c.envelopeId)?.name ?? c.envelopeId)
                .join(' y ')
            : envelopeFor(found.proposal, getOrchestrator().envelopes(found.proposal.userId))?.name,
    };
  });

  if (!view) {
    return (
      <Frame>
        <div className="belo-card space-y-4 p-8 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-belo-violet-soft text-belo-violet-text">
            <Icon name="lock" size={26} />
          </span>
          <h1 className="belo-display text-4xl">Aprobación no encontrada</h1>
          <p className="text-sm text-belo-muted">El link no existe o ya se reinició la demo. No se movió nada.</p>
          <Link href="/chat" className="belo-btn belo-btn-primary">
            Volver al chat
          </Link>
        </div>
      </Frame>
    );
  }

  const { operation, proposal, code, mailedTo, secondsLeft, yields, envelope } = view;
  const pct = (rate: string) => `${new Decimal(rate).times(100).toFixed().replace('.', ',')}%`;
  const waiting = operation.status === 'awaiting_approval' && secondsLeft > 0;
  const destino = destinationText(proposal);
  const cushion = franciscoRules(proposal.userId).find((r) => r.type === 'idle_balance' && r.active)?.params.cushion;
  const done = operation.status === 'success';
  const cancelled = operation.status === 'rejected';

  return (
    <Frame>
      <div className="belo-card p-5 sm:p-7">
        <div className="text-center">
          <span
            className={`relative mx-auto grid size-16 place-items-center rounded-2xl text-white ${done ? 'bg-belo-mint-ink' : 'bg-belo-violet'}`}
          >
            <Icon name={done ? 'check' : 'lock'} size={28} />
            <span className="absolute -bottom-1.5 -right-1.5 grid size-6 place-items-center rounded-full border-2 border-belo-card bg-belo-mint text-black">
              <Icon name="check" size={12} />
            </span>
          </span>
          <p className="belo-label mt-4 text-belo-muted">Belo · simulado para la demo</p>
          <h1 className="belo-display mt-1 text-[2.75rem] sm:text-5xl">{done ? 'Operación aprobada' : 'Aprobar operación'}</h1>
          <p className="mt-1 text-sm text-belo-muted">
            Confirmación de seguridad <span className="whitespace-nowrap font-mono">#{operation.beloRef}</span>
          </p>
          {waiting && (
            <span className="belo-chip belo-chip-warn mt-3 !px-3 !py-1.5 !text-xs">
              <Icon name="clock" size={14} /> Expira en <Countdown secondsLeft={secondsLeft} />
            </span>
          )}
        </div>

        <section className="mt-6 rounded-2xl border bg-belo-canvas p-4 sm:p-5" aria-label="Detalle de la operación">
          <div className="flex items-center justify-between gap-2">
            <span className="belo-chip">
              {operationLabel(proposal)}
            </span>
            <span
              className={`belo-chip ${done ? 'belo-chip-mint' : operation.status === 'failed' || operation.status === 'expired' || cancelled ? 'belo-chip-error' : 'belo-chip-warn'}`}
              data-testid="status"
            >
              {STATUS_TEXT[operation.status] ?? operation.status}
            </span>
          </div>
          <p className="mt-4 text-center text-[2.6rem] font-extrabold leading-tight tracking-tight sm:text-5xl">
            {formatMoney(proposal.amount)}
          </p>
          <p className="mt-1 text-center text-sm text-belo-muted">Pasar {destino}</p>

          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 border-t pt-4 text-sm">
            <dt className="text-belo-muted">Regla activada</dt>
            <dd className="text-right font-semibold">{RULE_LABEL[proposal.ruleType]}</dd>
            {envelope && (
              <>
                <dt className="text-belo-muted">Sobre</dt>
                <dd className="text-right font-semibold">{envelope}</dd>
              </>
            )}
            <dt className="text-belo-muted">Cuenta</dt>
            <dd className="break-words text-right font-mono text-xs">{proposal.calculation}</dd>
            {cushion && proposal.ruleType === 'idle_balance' && (
              <>
                <dt className="text-belo-muted">Colchón protegido</dt>
                <dd className="text-right font-semibold text-belo-mint-ink">
                  {formatMoney({ amount: cushion, currency: 'COLt' })} intacto
                </dd>
              </>
            )}
            <dt className="text-belo-muted">Referencia</dt>
            <dd className="text-right font-mono">{operation.beloRef}</dd>
          </dl>
          <p className="mt-4 flex items-baseline justify-between gap-3 border-t pt-4">
            <span className="text-sm font-semibold">Saldo final tras la operación</span>
            <span className="whitespace-nowrap text-xl font-extrabold sm:text-2xl">{formatMoney(proposal.balanceAfter)}</span>
          </p>
        </section>

        {/* El sponsor es esencial: qué herramientas del MCP de Belo usa esta operación, paso a paso */}
        <section className="mt-4 rounded-2xl border p-4 text-sm" aria-label="Así lo hace en Belo">
          <h2 className="font-bold">Así lo hace en Belo</h2>
          {beloSteps(proposal).length > 0 ? (
            <ol className="mt-2 space-y-1.5">
              {beloSteps(proposal).map((s, i) => (
                <li key={s.tool} className="flex gap-2">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-belo-violet-soft text-[11px] font-bold text-belo-violet-text">
                    {i + 1}
                  </span>
                  <span>
                    <code className="font-mono text-xs">{s.tool}</code> <span className="text-belo-muted">· {s.what}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-belo-muted">No pasa por Belo: es un sobre, la plata sigue en tu cuenta y solo queda marcada.</p>
          )}
          <p className="mt-2 text-xs text-belo-muted">Son las mismas herramientas del MCP de Belo; en la demo responden con datos simulados.</p>
        </section>

        {yields && (
          <section className="mt-4 space-y-3 rounded-2xl border p-4 text-sm" aria-label="Pesos o dólares">
            <h2 className="font-bold">Pesos o dólares: cuánto rendiría en un año</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border p-3">
                <p className="text-xs text-belo-muted">Si se queda en pesos (COLt, {pct(yields.colt.rate)})</p>
                <p className="mt-1 text-lg font-extrabold">
                  {formatMoney({ amount: yields.colt.yearly, currency: 'COLt' })}
                </p>
              </div>
              <div className="rounded-xl border p-3">
                <p className="text-xs text-belo-muted">Si pasa a dólares (USDT, {pct(yields.usdt.rate)})</p>
                <p className="mt-1 text-lg font-extrabold">
                  {formatMoney({ amount: yields.usdt.yearly, currency: 'COLt' })}
                </p>
              </div>
            </div>
            <p className="text-belo-muted">
              {yields.higher === 'COLt'
                ? `En pesos rinde ${formatMoney({ amount: yields.difference, currency: 'COLt' })} más al año. En dólares rinde menos, pero ese ahorro no pierde valor si el peso baja.`
                : 'Con las tasas de hoy, en dólares rinde igual o más, y además no pierde valor si el peso baja.'}{' '}
              Cuenta con la tasa de hoy; las tasas cambian.
            </p>
          </section>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-2xl border border-belo-error/40 bg-belo-error/10 p-3 text-sm text-belo-error">
            {error}
          </p>
        )}

        {resent !== undefined && waiting && (
          <p role="status" className="mt-4 rounded-2xl bg-belo-violet-soft p-3 text-sm">
            Te enviamos un código nuevo; el anterior ya no sirve.{' '}
            {Number(resent) > 0 ? `Te quedan ${resent} reenvíos.` : 'Ya no te quedan reenvíos.'}
          </p>
        )}

        {cancelled && (
          <p role="status" className="mt-4 rounded-2xl bg-belo-error/10 p-4 text-sm font-medium text-belo-error">
            Cancelaste esta operación. No se movió nada de tu plata.
          </p>
        )}

        {done && (
          <p role="status" className="mt-4 rounded-2xl bg-belo-mint-soft p-4 text-sm font-medium text-belo-mint-ink">
            Listo. La operación se completó y te avisamos en el chat con tu saldo final.
          </p>
        )}

        {waiting && (
          <div className="mt-6 space-y-4">
            {/* El correo simulado va antes del código: es lo primero que se busca al aprobar en la demo */}
            {mailedTo && (
              <aside
                className="flex items-center gap-3 rounded-2xl border border-dashed border-belo-violet/40 bg-belo-canvas p-3 text-sm"
                aria-label="Código enviado por correo"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-belo-violet-soft text-belo-violet">
                  <Icon name="lock" size={16} />
                </span>
                <span className="min-w-0">
                  <span className="belo-label block text-belo-muted">Correo de Belo</span>
                  <span className="block">
                    Te enviamos el código de aprobación a <span className="font-semibold">{maskEmail(mailedTo)}</span>.
                    Revisa tu correo.
                  </span>
                  {/* Desde D29 todos usan este Francisco: quien prueba la demo (jurado) no tiene ese correo, así que
                      puede ver el mismo código aquí. Va plegado para que el video siga mostrando el paso del correo */}
                  {code && (
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-xs font-semibold text-belo-violet-text">
                        ¿No tienes ese correo? Ver el código de la demo
                      </summary>
                      <span className="mt-1 block">
                        Tu código es <span className="font-mono text-base font-bold tracking-widest">{code}</span>
                      </span>
                    </details>
                  )}
                </span>
              </aside>
            )}
            {code && !mailedTo && (
              <aside
                className="flex items-center gap-3 rounded-2xl border border-dashed border-belo-violet/40 bg-belo-canvas p-3 text-sm"
                aria-label="Correo simulado"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-belo-violet-soft text-belo-violet">
                  <Icon name="lock" size={16} />
                </span>
                <span className="min-w-0">
                  <span className="belo-label block text-belo-muted">Correo de Belo (simulado)</span>
                  <span className="block">
                    Tu código de aprobación es{' '}
                    <span className="font-mono text-base font-bold tracking-widest">{code}</span>
                  </span>
                </span>
              </aside>
            )}
            <ApproveForm action={approveAction.bind(null, operation.beloRef)} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <form action={resendCodeAction.bind(null, operation.beloRef)}>
                <button type="submit" className="font-semibold text-belo-violet-text underline-offset-2 hover:underline">
                  ¿No te llegó? Reenviar código
                </button>
              </form>
              <CancelButton action={cancelAction.bind(null, operation.beloRef)} />
            </div>
            <p className="flex gap-2 rounded-2xl bg-belo-violet-soft p-3 text-xs text-belo-muted">
              <Icon name="shield" size={16} className="shrink-0 text-belo-violet-text" />
              El asistente nunca ve este código: escríbelo solo aquí, nunca en el chat. Solo tú autorizas movimientos.
            </p>
          </div>
        )}

        {!waiting && operation.status === 'awaiting_approval' && (
          <p className="mt-4 text-sm">Esta aprobación venció. No se movió nada.</p>
        )}

        <Link href="/chat" className={`belo-btn mt-5 w-full ${waiting ? 'belo-btn-ghost' : 'belo-btn-primary'}`}>
          Volver al chat
        </Link>
      </div>
    </Frame>
  );
}
