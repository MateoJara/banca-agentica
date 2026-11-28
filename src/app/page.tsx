// Página de inicio provisional: comprueba de punta a punta que la app lee los saldos del mock.
import { getBelo, LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';

// Se calcula en cada petición, porque el saldo cambia durante la demo
export const dynamic = 'force-dynamic';

export default async function Home() {
  // Lee el estado compartido de la demo (Supabase), no solo la memoria de esta instancia
  const balances = await withDemoState(() => getBelo().getBalances(LAURA_ID));

  return (
    <main className="mx-auto max-w-md p-6 font-sans">
      <h1 className="text-2xl font-semibold">Banca agéntica</h1>
      <p className="mt-1 text-sm opacity-70">Saldos de Laura (Belo simulado)</p>
      <ul className="mt-4 space-y-2">
        {balances.map((b) => (
          <li key={b.currency} className="flex justify-between rounded border p-3">
            <span>{b.currency}</span>
            <span className="font-mono">{b.available}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
