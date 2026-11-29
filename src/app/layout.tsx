import type { Metadata } from "next";
import { Fragment_Mono, Inter, Sofia_Sans_Extra_Condensed } from "next/font/google";
import "./globals.css";
import { ChatFab } from "@/components/ChatFab";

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
      </body>
    </html>
  );
}
