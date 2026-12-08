import type { Metadata } from "next";
import { Cormorant_Garamond, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const display = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "COUP — Mesa Digital Oficial",
  description:
    "Recriação digital multiplayer fiel às regras oficiais do jogo de cartas Coup, com salas ao vivo, bots de IA e modo espectador configurável.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${sans.variable} ${display.variable} ${mono.variable} dark`}>
      <body className="font-sans antialiased selection:bg-[#c8a055]/30 selection:text-[#f6ecd7]">
        {children}
      </body>
    </html>
  );
}
