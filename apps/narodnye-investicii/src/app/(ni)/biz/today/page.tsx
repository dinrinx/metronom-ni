"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ActiveCampaignCard } from "@/components/campaign/ActiveCampaignCard";
import { STATUS_VIEW, TODAY } from "@/lib/bizSnapshot";
import { formatDate, formatRub } from "@/lib/format";
import { buildPlanForecast } from "@m/domain/planning/plan-mode";
import { CLARIFY_OPTIONS } from "@m/lib/demo/fixtures";
import { INDUSTRY_PROFILES } from "@m/lib/industry/profiles";
import { useBiz } from "@/state/useBiz";
import { BizShell } from "../_components/BizShell";

const LIVE = ["moderation", "active", "goal_reached", "paying_supplier", "paused"];

export default function TodayPage() {
  const { biz, snapshot, campaigns, profile, store, tenantId } = useBiz();
  const live = campaigns.find((campaign) => LIVE.includes(campaign.state));

  if (biz.mode === "plan" && biz.plan) {
    const forecast = buildPlanForecast(biz.plan, TODAY);
    return (
      <BizShell tab="today">
        <div className="flex flex-col gap-4 px-6 py-6">
          <p className="text-caption font-semibold uppercase text-text-secondary">Режим «План»</p>
          {forecast.shortfall > 0 ? (
            <Card>
              <p className="text-h2 text-ink" data-testid="plan-gap">
                До запуска не хватает {formatRub(forecast.shortfall)}
                {forecast.shortfallDate ? ` к ${formatDate(forecast.shortfallDate)}` : ""}
              </p>
              <p className="mt-2 text-caption text-text-secondary">
                Прогноз на 30 дней: разовые покупки, аренда, налог и выручка после запуска; резерв {formatRub(biz.plan.desiredReserve)}.
              </p>
              <Link href={`/biz/purchase?amount=${biz.plan.oneOffPurchases}&mode=plan`} className="mt-4 block">
                <Button fullWidth>Как закрыть</Button>
              </Link>
            </Card>
          ) : (
            <Card>
              <p className="text-h2 text-ink">Денег на запуск хватает</p>
            </Card>
          )}
          {live && <ActiveCampaignCard campaign={live} href={`/biz/campaign/${live.id}`} />}
        </div>
      </BizShell>
    );
  }

  const { state, nextRisk } = snapshot;

  // «Нужно уточнение»: агент нашёл в договоре поставщика две даты — пользователь подтверждает одну, ядро пересчитывает.
  function confirmSupplierDate(isoDate: string) {
    if (store.industryProfileId !== tenantId) store.dispatch({ type: "change_profile", profileId: tenantId });
    store.dispatch({ type: "pick_clarification_date", isoDate });
    store.dispatch({ type: "apply_clarification" });
  }
  const status = STATUS_VIEW[state.businessStatus];
  return (
    <BizShell tab="today">
      <div className="flex flex-col gap-4 px-6 py-6">
        <p className="text-caption text-text-secondary">{profile.industryLabel} · режим «Ритм»</p>
        <div className="rounded-lg p-4" style={{ background: status.soft }} data-testid="day-status">
          <p className="text-caption font-semibold uppercase" style={{ color: status.color }}>
            Вопрос дня
          </p>
          <p className="mt-1 text-card-title text-ink">{status.label}</p>
          {state.businessStatus === "needs_clarification" && (
            <>
              <p className="mt-1 text-caption text-text-secondary">
                В договоре поставщика на {INDUSTRY_PROFILES[tenantId].invoiceSubject} две даты первого платежа. Какая действует?
              </p>
              <div className="mt-3 flex gap-2">
                {CLARIFY_OPTIONS.map((option) => (
                  <Button key={option} variant="secondary" onClick={() => confirmSupplierDate(option)}>
                    {formatDate(option)}
                  </Button>
                ))}
              </div>
            </>
          )}
          {state.businessStatus === "ok" && state.clarificationChoice && (
            <p className="mt-1 text-caption text-text-secondary">
              Дата поставщика подтверждена: {formatDate(state.clarificationChoice)}. Деньги на неё защищены в конверте.
            </p>
          )}
        </div>
        <Card>
          <p className="text-caption uppercase text-text-secondary">Safe-to-Spend</p>
          <p className="mt-1 text-display text-ink" data-testid="today-sts">{formatRub(state.safeToSpend)}</p>
          <p className="mt-1 text-caption text-text-secondary">
            На счетах {formatRub(state.currentAccountsTotal)}, связано обязательствами {formatRub(state.committedTotal)}
          </p>
        </Card>
        {nextRisk && (
          <Card>
            <p className="text-caption uppercase text-text-secondary">Ближайший платёж</p>
            <p className="mt-1 text-body font-semibold text-ink">
              {nextRisk.title} — {formatRub(nextRisk.amount)} до {formatDate(nextRisk.dueDate!)}
            </p>
            <p className="mt-1 text-caption text-text-secondary">Защищён в конверте. Если станет туго: резерв, перенос платежа, сокращение закупки.</p>
          </Card>
        )}
        {live && <ActiveCampaignCard campaign={live} href={`/biz/campaign/${live.id}`} />}
      </div>
    </BizShell>
  );
}
