import type { Metadata, Viewport } from "next";
import { Fragment_Mono, Inter, Sofia_Sans_Extra_Condensed } from "next/font/google";
import "./globals.css";
import { ChatFab } from "@/components/ChatFab";
import { Onboarding } from "@/components/Onboarding";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const fragmentMono = Fragment_Mono({
  variable: "--font-fragment-mono",
  subsets: ["latin"],
  weight: "400",
});

// Rótulos grandes como los de belo.app (GIRA SIN ROLLOS)
const sofia = Sofia_Sans_Extra_Condensed({
  variable: "--font-sofia",
  subsets: ["latin"],
  weight: ["800", "900"],
});

export const metadata: Metadata = {
  title: "Banca agéntica",
  description: "Agente de ahorro cotidiano por WhatsApp sobre Belo",
};

// En el celular, al abrir el teclado se achica la pantalla (y no la tapa): el campo del chat queda a la vista
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
  themeColor: "#0f0f0f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: extensiones del navegador (Grammarly, gestores de contraseñas, Dark Reader,
    // traductores) agregan atributos a <html> y <body> antes de que React hidrate y disparan un aviso falso.
    <html lang="es" data-theme="dark" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${fragmentMono.variable} ${sofia.variable} antialiased`}
      >
        {children}
        <ChatFab />
        {/* Bienvenida de 4 tarjetas: sale sola la primera vez y se reabre con "?" en la barra */}
        <Onboarding />
      </body>
    </html>
  );
}
