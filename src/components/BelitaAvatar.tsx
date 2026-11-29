// Logo de Belita (public/belita.jpg, ícono cuadrado con esquinas redondeadas): barra superior y avatar del agente
// en el chat. Se recorta con esquinas redondeadas (no en círculo) para no cortar el libro ni la llama.
import Image from 'next/image';

export function BelitaAvatar({ size, className = '' }: { size: number; className?: string }) {
  return (
    <Image
      src="/belita.jpg"
      alt="Belita"
      width={size}
      height={size}
      className={`shrink-0 rounded-[24%] object-cover ${className}`}
    />
  );
}
