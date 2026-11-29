"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useBiz } from "@/state/useBiz";
import { BackLink, BizShell } from "../_components/BizShell";

const num = (value: string) => Number(value.replace(/\s/g, "")) || 0;

/** Режим «План» (SPEC 2.8 шаг 2): пять полей. */
export default function PlanSetupPage() {
  const router = useRouter();
  const { store } = useBiz();
  const [form, setForm] = useState({ rent: "60000", taxRegime: "usn6" as "usn6" | "npd", revenue: "250000", purchases: "180000", reserve: "50000" });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: event.target.value }));

  function save() {
    store.setBiz({
      mode: "plan",
      plan: {
        rent: num(form.rent),
        taxRegime: form.taxRegime,
        plannedRevenue: num(form.revenue),
        oneOffPurchases: num(form.purchases),
        desiredReserve: num(form.reserve),
      },
    });
    router.push("/biz/today");
  }

  return (
    <BizShell>
      <div className="flex flex-col px-6 py-6">
        <BackLink href="/biz" />
        <h1 className="mt-4 text-h1 text-ink">План запуска</h1>
        <p className="mt-2 text-body text-text-secondary">Пять цифр — и Метроном построит прогноз на 30 дней.</p>
        <div className="mt-6 flex flex-col gap-3">
          <label className="text-caption text-text-secondary">Аренда в месяц<Input inputMode="numeric" suffix="₽" value={form.rent} onChange={set("rent")} /></label>
          <label className="text-caption text-text-secondary">
            Налоговый режим
            <div className="mt-1 flex gap-2">
              {(["usn6", "npd"] as const).map((regime) => (
                <button key={regime} onClick={() => setForm((f) => ({ ...f, taxRegime: regime }))} className={`rounded-full px-3 py-1.5 text-caption font-medium ${form.taxRegime === regime ? "bg-primary text-white" : "bg-surface text-ink"}`}>
                  {regime === "usn6" ? "УСН 6%" : "НПД"}
                </button>
              ))}
            </div>
          </label>
          <label className="text-caption text-text-secondary">Плановая выручка в месяц<Input inputMode="numeric" suffix="₽" value={form.revenue} onChange={set("revenue")} /></label>
          <label className="text-caption text-text-secondary">Разовые покупки до запуска<Input inputMode="numeric" suffix="₽" value={form.purchases} onChange={set("purchases")} /></label>
          <label className="text-caption text-text-secondary">Желаемый резерв<Input inputMode="numeric" suffix="₽" value={form.reserve} onChange={set("reserve")} /></label>
        </div>
        <div className="mt-8">
          <Button fullWidth onClick={save}>Построить прогноз</Button>
        </div>
      </div>
    </BizShell>
  );
}
