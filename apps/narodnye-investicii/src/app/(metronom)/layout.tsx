import type { Metadata, Viewport } from "next";
import "@/styles/tokens.css";
import "./globals.css";
import { golosText } from "@/fonts/golos";
import { ConceptBadge } from "@/components/ConceptBadge";

export const metadata: Metadata = {
  title: "Метроном",
  description: "Интерактивный прототип AI-агента Метроном для финала 2026.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={golosText.variable}>
      <body>
        <ConceptBadge />
        {children}
      </body>
    </html>
  );
}
