'use client';
// Botón de envío que pide confirmación antes de una acción que no se deshace (borrar una categoría).
import type { ReactNode } from 'react';

export function ConfirmSubmit({ message, className, children }: { message: string; className?: string; children: ReactNode }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
