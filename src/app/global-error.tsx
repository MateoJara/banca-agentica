'use client';
// Último respaldo: si falla el layout raíz, Next muestra esto en lugar de su pantalla en blanco. Reemplaza
// todo el documento, así que trae su propio <html> y estilos mínimos (sin depender de nada que pueda fallar).
import './globals.css';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es" data-theme="dark">
      <body className="belo-sky grid min-h-dvh place-items-center p-5 font-sans">
        <main className="belo-card max-w-md space-y-4 p-8 text-center" role="alert">
          <h1 className="text-3xl font-extrabold">Algo falló</h1>
          <p className="text-sm text-belo-muted">
            La app no pudo cargar. No se movió nada de tu plata. Prueba de nuevo en unos segundos.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button type="button" onClick={reset} className="belo-btn belo-btn-primary">
              Intentar de nuevo
            </button>
            {/* <a> y no <Link>: el router puede ser justo lo que falló */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="belo-btn belo-btn-ghost">
              Ir al inicio
            </a>
          </div>
          {error.digest && (
            <p className="text-xs text-belo-muted">
              Código del error: <span className="font-mono">{error.digest}</span>
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
