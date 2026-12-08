import type { Metadata, Viewport } from "next";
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

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL ||
  "https://fantastic-blanchedalmond-wolf-37.hostingersite.com";

export const viewport: Viewport = {
  themeColor: "#0d0c0a",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "COUP Online — Engane a Corte. Sobreviva ao Golpe.",
    template: "%s | COUP Online",
  },
  description:
    "Jogue Coup online com amigos ou contra Bots inteligentes. Regras oficiais, blefes, contestações, salas ao vivo e modo espectador configurável.",
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: "COUP Online",
    title: "COUP Online — Engane a Corte. Sobreviva ao Golpe.",
    description:
      "Recriação digital multiplayer fiel às regras oficiais do Coup. Entre em uma sala aberta, convide amigos ou jogue agora contra Bots!",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "COUP Online — Salão da Corte com as 5 cartas oficiais",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "COUP Online — Engane a Corte. Sobreviva ao Golpe.",
    description:
      "Jogue Coup online com amigos ou contra Bots inteligentes. Regras oficiais, salas ao vivo e ranking global.",
    images: ["/og-image.jpg"],
  },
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
