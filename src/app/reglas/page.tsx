// Reglas del agente (Mockups estilo: "Reglas IA"). Laura fija aquí colchón, porcentajes, horas y topes;
// el agente solo propone dentro de estos límites. Cada tarjeta se guarda por separado y se valida en el
// servidor. Cambiar una regla nunca mueve plata: solo cambia lo que el agente puede proponer después.
import type { ReactNode } from 'react';
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator, lauraRules } from '@/lib/orchestrator';
import { countPending, getBitacora } from '@/app/panel/bitacora';
import { saveRulesAction } from './actions';

export const dynamic = 'force-dynamic';

type Params = { error?: string; ok?: string; rule?: string };

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-belo-muted">{hint}</span>}
    </label>
  );
}

function Card({
  id,
  title,
  text,
  icon,
  params,
  active,
  children,
}: {
  id: 'idle_balance' | 'round_up' | 'caps';
  title: string;
  text: string;
  icon: 'bot' | 'shield' | 'refresh';
  params: Params;
  active?: boolean;
  children: ReactNode;
}) {
  const mine = params.rule === id;
  return (
    <form action={saveRulesAction} className="belo-card space-y-4 p-6" aria-label={title}>
      <input type="hidden" name="section" value={id} />
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-belo-violet-soft text-belo-violet">
          <Icon name={icon} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{title}</h2>
          <p className="text-sm text-belo-muted">{text}</p>
        </div>
        {active !== undefined && (
          <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="active" defaultChecked={active} className="size-4 accent-[#5818d7]" />
            Activa
          </label>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
      {mine && params.error && (
        <p role="alert" className="rounded-2xl border border-belo-error/40 bg-belo-error/10 p-3 text-sm text-belo-error">
          {params.error}
        </p>
      )}
      {params.ok === id && (
        <p role="status" className="rounded-2xl bg-belo-mint-soft p-3 text-sm font-medium text-belo-mint-ink">
          Guardado. El agente ya usa estos valores.
        </p>
      )}
      <button type="submit" className="belo-btn belo-btn-primary">
        Guardar cambios
      </button>
    </form>
  );
}

const input = 'belo-input mt-1';

export default async function ReglasPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { rules, pending } = await withDemoState(async () => {
    getOrchestrator(); // registra el estado del orquestador antes de leer
    return { rules: lauraRules(LAURA_ID), pending: countPending(getBitacora()) };
  });
  const rule = (t: string) => rules.find((r) => r.type === t);
  const idle = rule('idle_balance');
  const round = rule('round_up');
  const daily = rule('daily_cap');
  const monthly = rule('monthly_cap');

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="reglas" pending={pending} />
        <div className="mx-auto mt-8 max-w-[1280px]">
          <p className="belo-label text-belo-mint">Tú fijas las reglas</p>
          <h1 className="belo-display mt-2 text-5xl text-white sm:text-6xl">
            Reglas del <span className="text-belo-mint">agente</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-white/70">
            El agente solo propone dentro de estos límites y nada se mueve sin tu aprobación en Belo. Cambiar una regla no
            mueve plata: solo cambia lo que el agente puede proponer después.
          </p>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
        <div className="mx-auto grid max-w-[1280px] gap-6 lg:grid-cols-2">
          {idle && (
            <Card
              id="idle_balance"
              title="Saldo ocioso"
              text="Si tu saldo en pesos lleva horas quieto, el agente propone ahorrar una parte de lo que pasa del colchón."
              icon="bot"
              params={params}
              active={idle.active}
            >
              <Field label="Colchón protegido (pesos)" hint="El agente nunca propone mover plata por debajo de este saldo.">
                <input name="cushion" inputMode="numeric" defaultValue={idle.params.cushion} className={input} />
              </Field>
              <Field label="Horas sin movimiento" hint="Entre 1 y 72 horas.">
                <input name="idleHours" inputMode="numeric" defaultValue={idle.params.idleHours} className={input} />
              </Field>
              <Field label="Porcentaje del excedente" hint="Entre 1 % y 100 % de lo que pasa del colchón.">
                <input name="percent" inputMode="numeric" defaultValue={idle.params.percent} className={input} />
              </Field>
            </Card>
          )}

          {round && (
            <Card
              id="round_up"
              title="Redondeo diario"
              text="Cada gasto se redondea al siguiente múltiplo y lo que sobra va al sobre de redondeo, en un lote al día."
              icon="refresh"
              params={params}
              active={round.active}
            >
              <Field label="Redondear al múltiplo de (pesos)" hint="Entre $1.000 y $100.000.">
                <input name="multiple" inputMode="numeric" defaultValue={round.params.multiple} className={input} />
              </Field>
              <Field label="Hora del lote (Colombia)" hint="Formato HH:MM, por ejemplo 20:00.">
                <input name="batchAt" defaultValue={round.params.batchAt} placeholder="20:00" className={input} />
              </Field>
            </Card>
          )}

          {daily && monthly && (
            <Card
              id="caps"
              title="Topes de seguridad"
              text="Lo máximo que el agente puede mover en un día y en un mes. Aplican a todas las reglas."
              icon="shield"
              params={params}
            >
              <Field label="Tope diario (pesos)">
                <input name="daily" inputMode="numeric" defaultValue={daily.params.amount} className={input} />
              </Field>
              <Field label="Tope mensual (pesos)" hint="No puede ser menor que el diario.">
                <input name="monthly" inputMode="numeric" defaultValue={monthly.params.amount} className={input} />
              </Field>
            </Card>
          )}
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
