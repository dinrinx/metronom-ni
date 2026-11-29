"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { TODAY } from "@/lib/bizSnapshot";
import { formatDate, formatRub } from "@/lib/format";
import { buildPlanForecast, type PlanInputs } from "@m/domain/planning/plan-mode";
import { CampaignCard } from "@/app/(ni)/ni/campaigns/_components/CampaignCard";
import { useBiz } from "@/state/useBiz";
import { BackLink, BizShell } from "../_components/BizShell";

const num = (value: string) => Number(value.replace(/\s/g, "")) || 0;
const LIVE = ["moderation", "active", "goal_reached", "paying_supplier", "paused"];

/** Режим «План» (SPEC 2.1, 2.8): пять полей → «Сегодня» в «Плане»: «До запуска не хватает X ₽ к дате Y» и «Как закрыть». */
export default function PlanPage() {
  const { mounted, biz, store, campaigns } = useBiz();
  const [editing, setEditing] = useState(false);
  if (!mounted) return null;
  const plan = biz.mode === "plan" ? biz.plan : null;

  if (!plan || editing) {
    return (
      <PlanForm
        initial={plan}
        onSave={(next) => {
          store.setBiz({ mode: "plan", plan: next });
          setEditing(false);
        }}
      />
    );
  }

  const forecast = buildPlanForecast(plan, TODAY);
  const live = campaigns.find((campaign) => LIVE.includes(campaign.state));
  return (
    <BizShell>
      <div className="flex flex-col gap-4 px-6 py-6">
        <p className="text-caption font-semibold uppercase text-text-secondary">Сегодня · режим «План»</p>
        <Card>
          {forecast.shortfall > 0 ? (
            <>
              <p className="text-h2 text-ink" data-testid="plan-gap">
                До запуска не хватает {formatRub(forecast.shortfall)}
                {forecast.shortfallDate ? ` к ${formatDate(forecast.shortfallDate)}` : ""}
              </p>
              <p className="mt-2 text-caption text-text-secondary">
                Прогноз на 30 дней: разовые покупки {formatRub(plan.oneOffPurchases)}, аренда {formatRub(plan.rent)}, налог и выручка после
                запуска; резерв {formatRub(plan.desiredReserve)}. Минимум за 30 дней: {formatRub(forecast.plan.minimumBalance)}.
              </p>
              <Link
                className="mt-4 block"
                href={`/biz/purchase?amount=${plan.oneOffPurchases}&item=${encodeURIComponent("Разовые покупки до запуска")}`}
              >
                <Button fullWidth>Как закрыть</Button>
              </Link>
            </>
          ) : (
            <p className="text-h2 text-ink" data-testid="plan-gap">Денег на запуск хватает</p>
          )}
        </Card>

        {live && (
          <Link href={`/ni/campaigns/${live.id}?from=metronom`} data-testid="plan-campaign-card">
            <CampaignCard campaign={live} />
          </Link>
        )}

        <Button variant="secondary" fullWidth onClick={() => setEditing(true)}>
          Изменить план
        </Button>
        <Button
          variant="ghost"
          fullWidth
          onClick={() => {
            store.setBiz({ mode: "rhythm" });
            window.location.assign("/metronom");
          }}
        >
          Бизнес уже работает — перейти в «Ритм»
        </Button>
      </div>
    </BizShell>
  );
}

function PlanForm({ initial, onSave }: { initial: PlanInputs | null; onSave: (plan: PlanInputs) => void }) {
  const [form, setForm] = useState({
    rent: String(initial?.rent ?? 60_000),
    taxRegime: initial?.taxRegime ?? ("usn6" as "usn6" | "npd"),
    revenue: String(initial?.plannedRevenue ?? 250_000),
    purchases: String(initial?.oneOffPurchases ?? 180_000),
    reserve: String(initial?.desiredReserve ?? 50_000),
  });
  const set = (key: "rent" | "revenue" | "purchases" | "reserve") => (event: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: event.target.value }));

  return (
    <BizShell>
      <div className="flex flex-col px-6 py-6">
        <BackLink href="/metronom" label="Назад в Метроном" />
        <h1 className="mt-4 text-h1 text-ink">План запуска</h1>
        <p className="mt-2 text-body text-text-secondary">Пять цифр — и Метроном построит прогноз на 30 дней и найдёт дату нехватки денег.</p>
        <div className="mt-6 flex flex-col gap-3">
          <label className="text-caption text-text-secondary">
            Аренда в месяц
            <Input inputMode="numeric" suffix="₽" value={form.rent} onChange={set("rent")} />
          </label>
          <div className="text-caption text-text-secondary">
            Налоговый режим
            <div className="mt-1 flex gap-2">
              {(["usn6", "npd"] as const).map((regime) => (
                <button
                  key={regime}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, taxRegime: regime }))}
                  className={`rounded-full px-3 py-1.5 text-caption font-medium ${form.taxRegime === regime ? "bg-primary text-white" : "bg-surface text-ink"}`}
                >
                  {regime === "usn6" ? "УСН 6%" : "НПД"}
                </button>
              ))}
            </div>
          </div>
          <label className="text-caption text-text-secondary">
            Плановая выручка в месяц
            <Input inputMode="numeric" suffix="₽" value={form.revenue} onChange={set("revenue")} />
          </label>
          <label className="text-caption text-text-secondary">
            Разовые покупки до запуска
            <Input inputMode="numeric" suffix="₽" value={form.purchases} onChange={set("purchases")} />
          </label>
          <label className="text-caption text-text-secondary">
            Желаемый резерв
            <Input inputMode="numeric" suffix="₽" value={form.reserve} onChange={set("reserve")} />
          </label>
        </div>
        <div className="mt-8">
          <Button
            fullWidth
            onClick={() =>
              onSave({
                rent: num(form.rent),
                taxRegime: form.taxRegime,
                plannedRevenue: num(form.revenue),
                oneOffPurchases: num(form.purchases),
                desiredReserve: num(form.reserve),
              })
            }
          >
            Построить прогноз
          </Button>
        </div>
      </div>
    </BizShell>
  );
}
