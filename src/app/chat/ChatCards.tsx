'use client';
// Tarjetas del chat (Mockups estilo/chat_*): resumen de cuenta, propuesta con botones, aprobación y aviso
// de vencimiento. Son solo presentación: los botones mandan las mismas frases que Francisco escribiría
// ("sí, adelante", "después", "no, gracias"), así que todo pasa por el router y el orquestador de siempre.
import { Icon } from '@/components/icons';
import type { ChatCard } from '@/lib/agent/cards';
import { formatMoney } from '@/lib/format';
import { proposalContext, proposalDestination, proposalLabel, rateLabel } from './cards-view';

const hora = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' });

export type SendFn = (text: string) => void;

function Shell({ tone = 'violet', icon, label, children }: { tone?: 'violet' | 'warn'; icon: 'trend' | 'lock' | 'hourglass' | 'wallet' | 'receipt' | 'camera'; label: string; children: React.ReactNode }) {
  return (
    <div className={`w-full min-w-[240px] overflow-hidden rounded-2xl border bg-belo-card ${tone === 'warn' ? 'border-belo-warn/40' : ''}`}>
      <div className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold ${tone === 'warn' ? 'bg-belo-warn/10 text-belo-warn' : 'bg-belo-violet-soft text-belo-violet-text'}`}>
        <Icon name={icon} size={15} />
        <span className="belo-label !text-[10px]">{label}</span>
      </div>
      <div className="space-y-3 p-4">{children}</div>
    </div>
  );
}

/** Respuestas rápidas: mandan exactamente lo que Francisco escribiría. Se usan en tarjetas y en mensajes de texto. */
export function Actions({ onSend }: { onSend: SendFn }) {
  return (
    <div className="mt-1 grid grid-cols-2 gap-2 border-t pt-3" role="group" aria-label="Responder">
      <button type="button" onClick={() => onSend('sí, adelante')} className="belo-btn belo-btn-primary col-span-2 !py-2.5">
        <Icon name="check" size={16} /> Sí, adelante
      </button>
      <button type="button" onClick={() => onSend('después')} className="belo-btn belo-btn-ghost !px-2 !py-2">
        Después
      </button>
      <button type="button" onClick={() => onSend('no, gracias')} className="belo-btn belo-btn-ghost !px-2 !py-2">
        No, gracias
      </button>
    </div>
  );
}

export function CardView({ card, open, onSend }: { card: ChatCard; open: boolean; onSend: SendFn }) {
  switch (card.kind) {
    case 'balance': {
      const colt = card.balances.find((b) => b.currency === 'COLt');
      const usdt = card.balances.find((b) => b.currency === 'USDT');
      return (
        <Shell icon="wallet" label="Resumen de cuenta">
          <div>
            <p className="text-3xl font-extrabold tracking-tight">{colt ? formatMoney(colt) : '—'}</p>
            <p className="text-xs text-belo-muted">disponibles en pesos{usdt ? ` · ${formatMoney(usdt)}` : ''}</p>
          </div>
          {card.cushion && (
            <p className="flex items-center gap-2 text-sm">
              <Icon name="shield" size={15} className="text-belo-mint-ink" />
              <span>
                <strong>{formatMoney({ amount: card.cushion, currency: 'COLt' })}</strong> en colchón protegido
              </span>
            </p>
          )}
          {card.goal && (
            <div className="rounded-xl border bg-belo-canvas p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Icon name="flag" size={14} className="text-belo-violet-text" /> Meta: {card.goal.name}
                </span>
                <span className="belo-chip belo-chip-mint">{card.goal.percent}%</span>
              </div>
              <div className="belo-bar mt-2">
                <span style={{ width: `${Math.max(card.goal.percent, card.goal.percent > 0 ? 3 : 0)}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-belo-muted">
                {formatMoney({ amount: card.goal.saved, currency: card.goal.currency ?? 'COLt' })} de{' '}
                {formatMoney({ amount: card.goal.target, currency: card.goal.currency ?? 'COLt' })}
              </p>
            </div>
          )}
        </Shell>
      );
    }

    case 'proposal': {
      const context = proposalContext(card.lines);
      const destino = proposalDestination(card);
      return (
        <Shell icon="trend" label={proposalLabel(card.title)}>
          {card.notice?.map((n, i) => (
            <p key={i} className="rounded-xl border border-belo-violet/30 bg-belo-violet-soft px-3 py-2 text-xs">
              {n}
            </p>
          ))}
          <div>
            <p className="belo-label text-belo-muted">Monto a movilizar</p>
            <p className="text-3xl font-extrabold tracking-tight">{formatMoney(card.amount)}</p>
            <p className="text-sm text-belo-muted">{destino}</p>
          </div>
          {context.length > 0 && (
            <ul className="space-y-1 text-sm">
              {context.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          )}
          {card.toCurrency === 'USDT' && card.rates?.colt && card.rates.usdt && (
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl border bg-belo-canvas p-2.5">
                <p className="text-xs text-belo-muted">Pesos (COLt)</p>
                <p className="font-bold">{rateLabel(card.rates.colt)}</p>
              </div>
              <div className="rounded-xl border border-belo-violet/40 bg-belo-violet-soft p-2.5">
                <p className="text-xs text-belo-muted">Dólares (USDT)</p>
                <p className="font-bold">{rateLabel(card.rates.usdt)}</p>
              </div>
            </div>
          )}
          <p className="flex items-baseline justify-between gap-3 border-t pt-3 text-sm">
            <span className="text-belo-muted">{card.balanceLabel ?? 'Saldo restante en cuenta'}</span>
            <strong>{formatMoney(card.balanceAfter)}</strong>
          </p>
          <p className="flex items-center gap-1.5 text-xs text-belo-muted">
            <Icon name="clock" size={13} /> Vence a las {hora.format(new Date(card.expiresAt))} (hora de la demo)
          </p>
          {open && <Actions onSend={onSend} />}
        </Shell>
      );
    }

    case 'approval':
      return (
        <Shell icon="lock" label="Aprobar operación en Belo">
          <div>
            <p className="text-sm text-belo-muted">{card.destination}</p>
            <p className="text-3xl font-extrabold tracking-tight">{formatMoney(card.amount)}</p>
            <p className="font-mono text-xs text-belo-muted">#{card.beloRef}</p>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-belo-muted">
            <Icon name="clock" size={13} /> Vence a las {hora.format(new Date(card.expiresAt))} (hora de la demo)
          </p>
          <a href={card.href} className="belo-btn belo-btn-primary w-full no-underline">
            <Icon name="lock" size={16} /> Aprobar en Belo
          </a>
          <p className="flex gap-2 text-xs text-belo-muted">
            <Icon name="shield" size={14} className="shrink-0 text-belo-violet-text" />
            El código te llega al correo. Escríbelo solo en Belo, nunca aquí.
          </p>
        </Shell>
      );

    case 'invoice': {
      const warn = card.warnings.length > 0;
      return (
        <Shell
          tone={warn ? 'warn' : 'violet'}
          icon={card.source === 'photo' ? 'camera' : 'receipt'}
          label={
            card.paid
              ? card.source === 'photo'
                ? 'Comprobante leído de tu foto'
                : 'Comprobante leído'
              : card.source === 'photo'
                ? 'Factura leída de tu foto'
                : 'Factura leída'
          }
        >
          <div>
            <p className="text-sm text-belo-muted">{card.issuer}</p>
            <p className="text-3xl font-extrabold tracking-tight">{formatMoney(card.amount)}</p>
            {card.concept && <p className="text-xs text-belo-muted">{card.concept}</p>}
          </div>
          {card.paid ? (
            <p className="flex items-center gap-1.5 text-sm text-belo-mint-ink">
              <Icon name="check" size={15} /> Ya está pagado. No hay nada que pagar.
            </p>
          ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-belo-muted">Pagar a</dt>
            <dd className="text-right font-mono">{card.belotag ?? '—'}</dd>
            {card.dueDate && (
              <>
                <dt className="text-belo-muted">Vence</dt>
                <dd className="text-right">{card.dueDate}</dd>
              </>
            )}
          </dl>
          )}
          {card.paid ? null : warn ? (
            <ul className="space-y-1.5" aria-label="Alertas">
              {card.warnings.map((w) => (
                <li key={w} className="rounded-xl bg-belo-error/10 p-2.5 text-sm text-belo-error">
                  ⚠️ {w}
                </li>
              ))}
              <li className="text-xs text-belo-muted">No la pago sin que la revises.</li>
            </ul>
          ) : card.note ? (
            <p className="rounded-xl bg-belo-warn/10 p-2.5 text-sm text-belo-warn">
              {card.note} Confirma que {card.belotag ?? 'el belotag'} sea de quien te cobra antes de pagar.
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-sm text-belo-mint-ink">
              <Icon name="check" size={15} /> Coincide con lo que ya pagaste.
            </p>
          )}
          {card.proposal && (
            <>
              <p className="flex items-baseline justify-between gap-3 border-t pt-3 text-sm">
                <span className="text-belo-muted">Saldo después de pagar</span>
                <strong>{formatMoney(card.proposal.balanceAfter)}</strong>
              </p>
              {card.source === 'photo' && (
                <p className="flex gap-1.5 text-xs text-belo-muted">
                  <Icon name="shield" size={14} className="shrink-0 text-belo-violet-text" />
                  Revisa que el monto y el belotag coincidan con tu foto antes de aprobar.
                </p>
              )}
              <p className="flex items-center gap-1.5 text-xs text-belo-muted">
                <Icon name="clock" size={13} /> La propuesta vence a las {hora.format(new Date(card.proposal.expiresAt))}
              </p>
              {open && <Actions onSend={onSend} />}
            </>
          )}
        </Shell>
      );
    }

    case 'reminder':
      return (
        <Shell tone="warn" icon="hourglass" label="Está por vencer">
          <p className="text-sm">
            Te quedan <strong>{card.minutesLeft} min</strong> para responder la propuesta de{' '}
            <strong>{formatMoney(card.amount)}</strong>. Si no respondes, vence y no se mueve nada.
          </p>
          {open && <Actions onSend={onSend} />}
        </Shell>
      );
  }
}
