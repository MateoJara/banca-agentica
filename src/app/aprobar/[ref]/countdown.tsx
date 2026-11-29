'use client';
// Cuenta regresiva hasta que vence la aprobación (15 min del preview de Belo).
// Usa la diferencia que calculó el servidor con el reloj de la demo, no la hora del navegador.
import { useEffect, useState } from 'react';
import { formatCountdown } from './code-input';

export function Countdown({ secondsLeft }: { secondsLeft: number }) {
  const [left, setLeft] = useState(secondsLeft);

  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      setLeft(Math.max(0, secondsLeft - Math.floor((Date.now() - started) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  return (
    <span className="font-mono tabular-nums" aria-live="off">
      {formatCountdown(left)}
    </span>
  );
}
