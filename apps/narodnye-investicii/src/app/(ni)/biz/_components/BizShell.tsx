import Link from "next/link";
import type { ReactNode } from "react";

/** Экраны «Проверка траты» и создания сбора внутри Метронома: шапка «Метроном · для клиентов ВТБ» (SPEC 3.3), без своей навигации. */
export function BizShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-center bg-surface md:min-h-full">
      <div className="w-full max-w-md bg-white pb-12">
        <header className="flex items-baseline justify-between px-6 pt-6">
          <span className="text-card-title font-bold text-ink">Метроном</span>
          <span className="text-caption text-text-secondary">для клиентов ВТБ</span>
        </header>
        {children}
      </div>
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label?: string }) {
  return (
    <Link href={href} className="text-body font-semibold leading-none text-ink" aria-label="Назад">
      ‹{label ? ` ${label}` : ""}
    </Link>
  );
}
