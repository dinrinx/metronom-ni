"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export type BizTab = "today" | "money" | "goals";

const TABS: { key: BizTab; label: string; href: string }[] = [
  { key: "today", label: "Сегодня", href: "/biz/today" },
  { key: "money", label: "Деньги", href: "/biz/money" },
  { key: "goals", label: "Цели", href: "/biz/goals" },
];

/** Оболочка Метронома: шапка «Метроном · для клиентов ВТБ» (SPEC 3.3) и три вкладки (SPEC 2.8). */
export function BizShell({ tab, children }: { tab?: BizTab; children: ReactNode }) {
  return (
    <div className="flex justify-center bg-surface md:min-h-full">
      <div className="w-full max-w-md bg-white pb-28">
        <header className="flex items-baseline justify-between px-6 pt-6">
          <span className="text-card-title font-bold text-ink">Метроном</span>
          <span className="text-caption text-text-secondary">для клиентов ВТБ</span>
        </header>
        {children}
      </div>
      {tab && (
        <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-center border-t border-border-default/60 bg-white/95" aria-label="Разделы Метронома">
          <div className="flex w-full max-w-md items-stretch justify-between px-4 py-2">
            {TABS.map((item) => {
              const active = item.key === tab;
              return (
                <Link key={item.key} href={item.href} className="flex flex-1 flex-col items-center gap-1 rounded-lg px-1 py-2">
                  <span className={`h-2 w-2 rounded-full ${active ? "bg-primary" : "bg-transparent"}`} />
                  <span className={`text-[12px] leading-none ${active ? "font-semibold text-primary" : "text-text-secondary"}`}>
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

export function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} className="text-2xl leading-none text-ink" aria-label="Назад">
      ‹
    </Link>
  );
}
