'use client';
// Botón de /reglas: mientras guarda dice "Guardando…" y no se puede volver a enviar.
import { useFormStatus } from 'react-dom';

export function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="belo-btn belo-btn-primary">
      {pending ? 'Guardando…' : 'Guardar cambios'}
    </button>
  );
}
