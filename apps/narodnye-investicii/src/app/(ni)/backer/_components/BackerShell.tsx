"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Оболочка бэкера в ВТБ Онлайн (SPEC 2.8, путь бэкера). Никаких данных Метронома. */
export function BackerShell({ tab, children }: { tab?: "storefront" | "rewards"; children: ReactNode }) {
  return (
    <div className="flex justify-center bg-surface md:min-h-full">
      <div className="w-full max-w-md bg-white pb-24">
        <header className="flex items-baseline justify-between px-6 pt-6">
          <span className="text-card-title font-bold text-ink">ВТБ Онлайн</span>
          <span className="text-caption text-text-secondary">Народный предзаказ</span>
        </header>
        {children}
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-center border-t border-border-default/60 bg-white/95" aria-label="Разделы бэкера">
        <div className="flex w-full max-w-md justify-around px-4 py-3">
          <Link href="/backer" className={`text-[12px] ${tab === "storefront" ? "font-semibold text-primary" : "text-text-secondary"}`}>Рядом с вами</Link>
          <Link href="/backer/rewards" className={`text-[12px] ${tab === "rewards" ? "font-semibold text-primary" : "text-text-secondary"}`}>Мои награды</Link>
        </div>
      </nav>
    </div>
  );
}
