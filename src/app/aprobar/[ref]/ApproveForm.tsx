'use client';
// Código de 6 dígitos en casillas separadas (Mockups estilo/aprobar_*). Al enviar viaja como un solo
// campo "code", igual que antes: el servidor sigue validando que sean 6 dígitos.
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { Icon } from '@/components/icons';

function Submit({ ready }: { ready: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={!ready || pending} className="belo-btn belo-btn-primary w-full !py-3 !text-base">
      <Icon name="lock" size={18} />
      {pending ? 'Aprobando…' : 'Confirmar y aprobar en Belo'}
    </button>
  );
}

export function ApproveForm({ action }: { action: (formData: FormData) => void | Promise<void> }) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join('');

  function setAt(i: number, value: string) {
    setDigits((d) => d.map((x, j) => (j === i ? value : x)));
  }

  function onChange(i: number, raw: string) {
    const all = raw.replace(/\D/g, '');
    // Si llegan varios dígitos juntos (autocompletar del celular o escribir muy rápido), se reparten
    if (all.length > 1) {
      const fill = all.slice(0, 6 - i);
      setDigits((d) => d.map((x, j) => (j >= i && j < i + fill.length ? fill[j - i] : x)));
      refs.current[Math.min(i + fill.length, 5)]?.focus();
      return;
    }
    setAt(i, all);
    if (all && i < 5) refs.current[i + 1]?.focus();
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    setDigits(Array.from({ length: 6 }, (_, i) => pasted[i] ?? ''));
    refs.current[Math.min(pasted.length, 5)]?.focus();
  }

  return (
    <form action={action} className="space-y-4">
      <fieldset>
        <legend className="text-center text-sm font-semibold">Código de verificación</legend>
        <p className="mt-1 text-center text-sm text-belo-muted">Escribe el código de 6 dígitos que te llegó al correo.</p>
        <div className="mt-3 flex justify-center gap-1.5 sm:gap-2">
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                refs.current[i] = el;
              }}
              value={d}
              onChange={(e) => onChange(i, e.target.value)}
              onKeyDown={(e) => onKeyDown(i, e)}
              onPaste={onPaste}
              inputMode="numeric"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              onFocus={(e) => e.target.select()}
              aria-label={`Dígito ${i + 1}`}
              className="belo-input !w-10 !rounded-xl !px-0 !py-3 text-center !text-xl font-bold sm:!w-11"
            />
          ))}
        </div>
        <input type="hidden" name="code" value={code} />
      </fieldset>
      <Submit ready={code.length === 6} />
    </form>
  );
}
