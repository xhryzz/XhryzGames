import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-xhryz-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-xhryz-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "XhryzGames — Optimizador nativo de rendimiento para Windows",
  description:
    "Sube FPS en PCs modestos y reduce input lag y micro-tirones en PCs gaming. Motor nativo en Rust de 2,5 MB con temporizador 0.50 ms, Auto-Turbo, Modo Eco sin cerrar Chrome y 13 ajustes 100 % reversibles.",
  openGraph: {
    title: "XhryzGames — Optimizador nativo para videojuegos en Windows",
    description:
      "7 días de prueba gratis sin tarjeta. Pago único de 9,99 € de por vida. 0,50 ms nativo, Auto-Turbo en 10 plataformas y respaldo completo en 1 clic.",
    images: [
      "https://raw.githubusercontent.com/xhryzz/XhryzGames/main/docs/screenshots/01-telemetria-turbo.png",
    ],
  },
};

export default function XhryzGamesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} min-h-screen bg-[#111317] text-[#E9EDF2] antialiased selection:bg-[#FF5A1F] selection:text-[#111317]`}
      style={{ fontFamily: "var(--font-xhryz-sans), system-ui, sans-serif" }}
    >
      {children}
    </div>
  );
}
