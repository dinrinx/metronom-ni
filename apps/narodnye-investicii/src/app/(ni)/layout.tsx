import type { Metadata } from "next";
import "./globals.css";
import { PhoneFrame } from "@/components/ui/PhoneFrame";
import { AppStateProvider } from "@/state/AppStateContext";
import { golosText } from "@/fonts/golos";

export const metadata: Metadata = {
  title: "Контур доверия",
  description: "Экосистема народных инвестиций для предпринимателей",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={`${golosText.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-white text-ink font-sans">
        <AppStateProvider>
          <PhoneFrame>{children}</PhoneFrame>
        </AppStateProvider>
      </body>
    </html>
  );
}
