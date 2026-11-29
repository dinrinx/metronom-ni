import type { NextConfig } from "next";

// Главный вход — кабинет Метронома /biz (три вкладки, SPEC 2.8); витрина бэкера — /backer; прежние зоны — /ni и /metronom.
// Оба живут в одном приложении, каждый со своим корневым layout.
const nextConfig: NextConfig = {
  // SPEC 2.7: сбор «Пересматриваю стратегию» скрыт, пока FEATURE_RECOVERY_CAMPAIGN не равен "true".
  env: { FEATURE_RECOVERY_CAMPAIGN: process.env.FEATURE_RECOVERY_CAMPAIGN ?? "false" },
  // В dev двойной запуск эффектов в StrictMode затирает сохранённое состояние НИ (AppStateProvider); на проде его нет.
  reactStrictMode: false,
  allowedDevOrigins: ["127.0.0.1"],
  async redirects() {
    return [{ source: "/", destination: "/biz", permanent: false }];
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
