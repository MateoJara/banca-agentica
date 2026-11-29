'use client';
// Código de 6 dígitos en casillas separadas (Mockups estilo/aprobar_*). Al enviar viaja como un solo
// campo "code", igual que antes: el servidor sigue validando que sean 6 dígitos.
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { Icon } from '@/components/icons';
import { CODE_LENGTH, pasteDigits, typeDigit } from './code-input';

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
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join('');

  function setAt(i: number, value: string) {
    setDigits((d) => d.map((x, j) => (j === i ? value : x)));
  }

  function onChange(i: number, raw: string) {
    const v = typeDigit(raw);
    setAt(i, v);
    if (v && i < 5) refs.current[i + 1]?.focus();
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const next = pasteDigits(e.clipboardData.getData('text'));
    if (!next) return;
    e.preventDefault();
    setDigits(next);
    refs.current[Math.min(next.filter(Boolean).length, CODE_LENGTH - 1)]?.focus();
  }

  return (
    <form action={action} className="space-y-4">
      <fieldset>
        <legend className="text-center text-sm font-semibold">Código de verificación</legend>
        <p className="mt-1 text-center text-sm text-belo-muted">Escribe el código de 6 dígitos que te llegó al correo.</p>
        <div className="mt-3 flex justify-center gap-2">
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
              maxLength={1}
              aria-label={`Dígito ${i + 1}`}
              className="belo-input !w-11 !rounded-xl !px-0 !py-3 text-center !text-xl font-bold"
            />
          ))}
        </div>
        <input type="hidden" name="code" value={code} />
      </fieldset>
      <Submit ready={code.length === CODE_LENGTH} />
    </form>
  );
}
