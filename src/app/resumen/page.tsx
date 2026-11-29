// Resumen del año (como Resumen.xlsx): indicadores, gasto por mes, semana y categoría, ingresos por fuente y
// presupuesto, con descarga en Excel y PDF. Solo lectura; usa el mismo estado de la demo que el panel.
import { Icon } from '@/components/icons';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { FRANCISCO_ID } from '@/lib/belo';
import { getDashboard } from '@/lib/dashboard/data';
import { agentMonth } from '@/lib/agent/history-chat';
import { currentDemoKey, withDemoState } from '@/lib/db/demo-state';
import { historyStore } from '@/lib/db/history-store';
import { nowIso } from '@/lib/watcher/clock';
import { AgentMoves } from './AgentMoves';
import { getOrchestrator } from '@/lib/orchestrator';
import { countPending, getBitacora } from '@/app/panel/bitacora';
import { Categories } from './Categories';
import { Flash } from './Flash';
import { greetingFor, monthLine } from './greeting';
import { ResumenClient } from './ResumenClient';

export const dynamic = 'force-dynamic';

// En pantalla solo van los últimos movimientos; el Excel los trae todos
const RECENT = 8;

export default async function ResumenPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; at?: string }> }) {
  const { ok, error, at } = await searchParams;
  const { dashboard, pending, agent } = await withDemoState(async () => {
    getOrchestrator(); // registra el estado del orquestador antes de leer
    const dashboard = await getDashboard(FRANCISCO_ID); // pone al día la tabla de movimientos
    // D32: lo que movió el agente, leído de la misma tabla (ya sincronizada por getDashboard)
    const agent = agentMonth(await historyStore().listMovements(currentDemoKey()), nowIso());
    return { dashboard, pending: countPending(getBitacora()), agent };
  });
  const d = { ...dashboard, movements: dashboard.movements.slice(0, RECENT) };

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="resumen" pending={pending} />
        <div className="mx-auto mt-8 flex max-w-[1280px] flex-wrap items-end justify-between gap-4">
          <div>
            <p className="belo-eyebrow">Tu año en cifras</p>
            <h1 className="belo-display mt-2 text-5xl text-white sm:text-6xl">
              Resumen <span className="text-belo-violet-text">{d.year}</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-white/70">
              <span className="font-semibold text-white">{greetingFor(dashboard.now)}, Francisco.</span> {monthLine(dashboard)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/api/resumen/excel" download className="belo-btn belo-btn-white">
              <Icon name="receipt" size={16} /> Descargar Excel
            </a>
            <a href="/api/resumen/pdf" download className="belo-btn belo-btn-on-dark">
              <Icon name="receipt" size={16} /> Descargar PDF
            </a>
          </div>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
        <div className="mx-auto max-w-[1280px] space-y-6">
          <ResumenClient d={d} />
          <AgentMoves a={agent} />
          <Categories
            categories={dashboard.categories}
            month={dashboard.months.at(-1)?.byCategory ?? {}}
            monthKey={dashboard.months.at(-1)?.key ?? `${dashboard.year}-01`}
            error={error}
          />
        </div>
      </main>
      <SiteFooter />
      <Flash ok={ok} error={error} at={at} />
    </div>
  );
}
