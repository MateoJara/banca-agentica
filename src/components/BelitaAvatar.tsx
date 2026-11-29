// Logo de Belita (public/belita.jpg, ya viene redondo): barra superior y avatar del agente en el chat.
import Image from 'next/image';

export function BelitaAvatar({ size, className = '' }: { size: number; className?: string }) {
  return (
    <Image
      src="/belita.jpg"
      alt="Belita"
      width={size}
      height={size}
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  );
}
