'use client';
// Cuenta regresiva hasta que vence la aprobación (15 min del preview de Belo).
// Usa la diferencia que calculó el servidor con el reloj de la demo, no la hora del navegador.
import { useEffect, useState } from 'react';

export function Countdown({ secondsLeft }: { secondsLeft: number }) {
  const [left, setLeft] = useState(secondsLeft);

  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      setLeft(Math.max(0, secondsLeft - Math.floor((Date.now() - started) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  const min = Math.floor(left / 60);
  const sec = String(left % 60).padStart(2, '0');
  return (
    <span className="font-mono tabular-nums" aria-live="off">
      {left > 0 ? `${min}:${sec}` : 'vencido'}
    </span>
  );
}
