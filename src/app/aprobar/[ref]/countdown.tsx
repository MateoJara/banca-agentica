'use client';
// Cuenta regresiva hasta que vence la aprobación (15 min del preview de Belo).
// Usa la diferencia que calculó el servidor con el reloj de la demo, no la hora del navegador.
// En los últimos 2 minutos se pone en rojo y el lector de pantalla avisa a los 2 min, a 1 min y al
// llegar a cero. No recarga la página: el vencimiento real lo decide el reloj de la demo (que no corre
// solo), así que una recarga volvería a mostrar la cuenta desde el principio.
import { useEffect, useRef, useState } from 'react';
import { formatCountdown } from './code-input';
import { countdownAnnouncement, countdownStage } from './countdown-alert';

export function Countdown({ secondsLeft }: { secondsLeft: number }) {
  const [left, setLeft] = useState(secondsLeft);
  const [announcement, setAnnouncement] = useState('');
  const previous = useRef(secondsLeft);

  useEffect(() => {
    const started = Date.now();
    previous.current = secondsLeft;
    const id = setInterval(() => {
      setLeft(Math.max(0, secondsLeft - Math.floor((Date.now() - started) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [secondsLeft]);

  useEffect(() => {
    const text = countdownAnnouncement(previous.current, left);
    previous.current = left;
    if (text) setAnnouncement(text);
  }, [left]);

  const stage = countdownStage(left);
  return (
    <>
      <span
        className={`font-mono tabular-nums ${stage === 'normal' ? '' : 'font-bold text-belo-error'}`}
        aria-live="off"
      >
        {formatCountdown(left)}
      </span>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </>
  );
}
