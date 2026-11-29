"use client";

// Отдельной навигации «Народного предзаказа» нет (SPEC 2.8): экраны НИ открываются из Метронома,
// вместо панели разделов — одна кнопка «Назад в Метроном».
export type NavTab = "main" | "history" | "payments" | "storefront" | "chats";

export function BottomNav(props: { active?: NavTab }) {
  void props;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-center border-t border-border-default/60 bg-white/95" aria-label="Назад в Метроном">
      <div className="flex w-full max-w-md px-4 py-3">
        {/* Метроном — другой корневой layout: обычная ссылка */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/safe-to-spend" className="text-body font-semibold text-primary" data-testid="back-to-metronom">
          ‹ Назад в Метроном
        </a>
      </div>
    </nav>
  );
}
