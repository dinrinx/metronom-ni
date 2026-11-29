import type { NextConfig } from "next";

// Стартовый экран — Метроном (/metronom → онбординг, затем «Сегодня»). Экраны «Народного предзаказа» открываются из него; витрина бэкера — /backer.
// Оба живут в одном приложении, каждый со своим корневым layout.
const nextConfig: NextConfig = {
  // Минимальный сервер для Docker и on-prem: .next/standalone/server.js без полного node_modules.
  // На Vercel (VERCEL=1) не включаем: у платформы свой сборщик Next, standalone ему не нужен (подозрение на причину ошибки деплоя 133dc8e3).
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  outputFileTracingRoot: __dirname,
  // SPEC 2.7: сбор «Пересматриваю стратегию» скрыт, пока FEATURE_RECOVERY_CAMPAIGN не равен "true".
  env: { FEATURE_RECOVERY_CAMPAIGN: process.env.FEATURE_RECOVERY_CAMPAIGN ?? "false" },
  // В dev двойной запуск эффектов в StrictMode затирает сохранённое состояние НИ (AppStateProvider); на проде его нет.
  reactStrictMode: false,
  allowedDevOrigins: ["127.0.0.1"],
  async redirects() {
    return [{ source: "/", destination: "/metronom", permanent: false }];
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
