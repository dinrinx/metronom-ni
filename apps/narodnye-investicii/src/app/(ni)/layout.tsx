import type { Metadata } from "next";
import "@/styles/tokens.css";
import "./globals.css";
import { PhoneFrame } from "@/components/ui/PhoneFrame";
import { AppStateProvider } from "@/state/AppStateContext";
import { golosText } from "@/fonts/golos";
import { ConceptBadge } from "@/components/ConceptBadge";

export const metadata: Metadata = {
  title: "Метроном — для клиентов ВТБ",
  description: "Экосистема «Народного предзаказа» для предпринимателей",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${golosText.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-white text-ink font-sans">
        <ConceptBadge />
        <AppStateProvider>
          <PhoneFrame>{children}</PhoneFrame>
        </AppStateProvider>
      </body>
    </html>
  );
}
