"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CAMPAIGN_STATE_LABEL, PAUSE_REASON_LABEL, backersLabel, campaignProgress } from "@/lib/campaignView";
import { formatRub } from "@/lib/format";
import { useAppState } from "@/state/AppStateContext";
import type { CampaignCommand } from "@m/domain/collect/campaign";
import { getTenantCampaign } from "@m/domain/access/access";

const PUBLISHED = ["active", "goal_reached", "paying_supplier"];

/** Управление сбором автором: действия по состоянию автомата, решения Policy Engine, журнал. */
export function CampaignManage({ id, backHref }: { id: string; backHref: string }) {
  const { activeProfile, collect, collectCommand, openInMetronom } = useAppState();
  const [error, setError] = useState<string | null>(null);

  // Только сборы своего бизнеса: чужой id → «не найден» (getTenantCampaign → FORBIDDEN).
  const access = getTenantCampaign(collect, activeProfile.id, id);
  const campaign = access.ok ? access.value : undefined;

  if (!campaign) {
    return (
      <div className="flex justify-center bg-surface">
        <div className="flex w-full max-w-md flex-col items-center bg-white px-6 py-16 text-center">
          <p className="text-body text-text-secondary">Сбор не найден в этом профиле</p>
          <Link href={backHref} className="mt-4 text-body font-semibold text-ink underline underline-offset-4">
            К списку сборов
          </Link>
        </div>
      </div>
    );
  }

  const { raised, backers, percent, barPercent } = campaignProgress(campaign);
  const audit = collect.audit.filter((event) => event.entity === "campaign" && event.entityId === campaign.id).slice(-6).reverse();
  const decisions = collect.policyDecisions.filter((decision) => decision.campaignId === campaign.id).slice(-3).reverse();
  const refunds = collect.refunds.filter((item) => campaign.contributions.some((c) => c.id === item.contributionId));
  const notified = new Set(collect.notifications.filter((n) => n.campaignId === campaign.id).map((n) => n.backerId)).size;
  const published = PUBLISHED.includes(campaign.state);
  const canOpenInMetronom = raised > 0 && (published || campaign.state === "fulfilled");

  function run(command: CampaignCommand) {
    setError(collectCommand(campaign!.id, command));
  }

  // Демо-управление: синтетические бэкеры покупают награды, пока сбор не дойдёт до цели.
  function fillToGoal() {
    const left = Math.max(0, campaign!.goalAmount - raised);
    const count = Math.ceil(left / campaign!.reward.unitPrice);
    const batch = `${campaign!.id}:fill:${campaign!.contributions.length}`;
    for (let index = 0; index < count; index += 1) {
      const error = collectCommand(campaign!.id, {
        type: "contribute",
        contributionId: `${batch}:${index}`,
        backerId: `backer_fill_${String(index + 1).padStart(3, "0")}`,
        amount: campaign!.reward.unitPrice,
      });
      if (error) return setError(error);
    }
    setError(null);
  }

  function openMetronom() {
    openInMetronom(campaign!.id);
    // Метроном — другой корневой layout; данные уже в общем сторе.
    // eslint-disable-next-line react-hooks/immutability
    window.location.href = "/campaign-handoff";
  }

  return (
    <div className="flex justify-center bg-surface">
      <div className="w-full max-w-md bg-white pb-10">
        <div className="px-6 py-6">
          <Link href={backHref} className="text-2xl leading-none text-ink" aria-label="Назад">
            ‹
          </Link>

          <div className="mt-4 flex items-center justify-between">
            <span className="text-caption font-semibold uppercase text-primary">Предзаказ</span>
            <span className="text-caption text-text-secondary" data-testid="campaign-state">
              {CAMPAIGN_STATE_LABEL[campaign.state]}
            </span>
          </div>
          <h1 className="mt-2 text-h1 text-ink">{campaign.title}</h1>
          <p className="mt-2 text-body text-text-secondary">
            Поставщик: {campaign.supplier.name}
            {campaign.supplier.verified ? " · проверен" : " · не проверен"}
          </p>

          <Card className="mt-4">
            <div className="h-2 rounded-full bg-white">
              <div className="h-2 rounded-full bg-primary" style={{ width: `${barPercent}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-caption text-text-secondary">
              <span>
                {formatRub(raised)} из {formatRub(campaign.goalAmount)}
              </span>
              <span>{percent}%</span>
            </div>
            <p className="mt-3 text-caption text-text-secondary">
              {backersLabel(backers)} · награда «{campaign.reward.title}» за {formatRub(campaign.reward.unitPrice)}
            </p>
          </Card>

          {(campaign.state === "refunding" || campaign.state === "refunded") && (
            <div className="mt-4 rounded-lg bg-surface p-3" role="status" data-testid="refund-summary">
              <p className="text-caption font-semibold text-ink">
                Возвращено {formatRub(refunds.reduce((sum, item) => sum + item.amount, 0))} — {new Set(refunds.map((item) => item.backerId)).size} бэкерам
              </p>
              <p className="mt-1 text-caption text-text-secondary">Возврат автоматический, каждому бэкеру ушло уведомление.</p>
            </div>
          )}

          {campaign.state === "paused" && (
            <div className="mt-4 rounded-lg bg-surface p-3" role="alert">
              <p className="text-caption font-semibold text-danger">Сбор на паузе: взносы и выплаты заморожены</p>
              <p className="mt-1 text-caption text-text-secondary">
                Причина: {campaign.pauseReasons.map((reason) => PAUSE_REASON_LABEL[reason]).join(", ")}. Уведомлено бэкеров: {notified}.
              </p>
            </div>
          )}

          <p className="mt-6 text-caption font-semibold uppercase text-text-secondary">Смета</p>
          <div className="mt-2 flex flex-col gap-2">
            {campaign.stages.map((stage) => (
              <div key={stage.id} className="flex items-center justify-between rounded-lg bg-surface p-3">
                <span className="text-body text-ink">{stage.title}</span>
                <span className="text-caption text-text-secondary">
                  {formatRub(stage.amount)} · {stage.paid ? "оплачено" : "ждёт"}
                </span>
              </div>
            ))}
          </div>

          {error && (
            <p className="mt-4 text-caption text-danger" role="alert" data-testid="campaign-error">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-2">
            {campaign.state === "moderation" && (
              <>
                <Button fullWidth onClick={() => run({ type: "approve" })}>
                  Демо-модерация: одобрить
                </Button>
                <Button fullWidth variant="secondary" onClick={() => run({ type: "reject", reason: "демо" })}>
                  Демо-модерация: отклонить
                </Button>
              </>
            )}
            {campaign.state === "active" && (
              <>
                <Button
                  fullWidth
                  onClick={() =>
                    run({
                      type: "contribute",
                      contributionId: `${campaign.id}:demo:${Date.now()}`,
                      backerId: `backer_demo_${campaign.contributions.length + 1}`,
                      amount: campaign.reward.unitPrice,
                    })
                  }
                >
                  Демо: бэкер поддержал на {formatRub(campaign.reward.unitPrice)}
                </Button>
                <Button fullWidth variant="secondary" onClick={fillToGoal}>
                  Демо: бэкеры добрали до цели
                </Button>
                <Button fullWidth variant="secondary" onClick={() => run({ type: "deadline_reached" })}>
                  Демо: наступил дедлайн
                </Button>
                {campaign.contributions.length === 0 && (
                  <Button fullWidth variant="ghost" onClick={() => run({ type: "cancel" })}>
                    Отменить сбор
                  </Button>
                )}
              </>
            )}
            {campaign.state === "goal_reached" && (
              <Button fullWidth onClick={() => run({ type: "start_payouts" })}>
                Начать выплаты поставщику
              </Button>
            )}
            {/* На паузе кнопки оплаты остаются: попытка выплаты показывает отказ Policy Engine (правило 6). */}
            {(campaign.state === "paying_supplier" || campaign.pausedFrom === "paying_supplier") &&
              campaign.stages
                .filter((stage) => !stage.paid)
                .map((stage) => (
                  <Button
                    key={stage.id}
                    fullWidth
                    onClick={() =>
                      run({
                        type: "pay_stage",
                        stageId: stage.id,
                        amount: stage.amount,
                        recipientAccountId: campaign.supplier.requisites.accountNumber,
                        authorConfirmed: true,
                      })
                    }
                  >
                    Подтвердить оплату «{stage.title}» — {formatRub(stage.amount)}
                  </Button>
                ))}
            {campaign.state === "paused" && (
              <>
                <Button fullWidth onClick={() => run({ type: "resume" })}>
                  Демо-модератор: проверено, возобновить
                </Button>
                <Button fullWidth variant="secondary" onClick={() => run({ type: "refund_paused" })}>
                  Вернуть взносы всем бэкерам
                </Button>
              </>
            )}
            {canOpenInMetronom && (
              <Button fullWidth variant="secondary" onClick={openMetronom}>
                Открыть в Метрономе
              </Button>
            )}
            {published && (
              <Link href={`/backer/c/${campaign.id}`} className="text-center text-caption font-semibold text-primary underline underline-offset-4">
                Как бэкеры видят сбор в ВТБ Онлайн
              </Link>
            )}
            {published && (
              <Button
                fullWidth
                variant="ghost"
                onClick={() =>
                  run({ type: "change_requisites", requisites: { accountNumber: "40702810000000000666", bik: "044525000" } })
                }
              >
                Демо-атака: сменить реквизиты поставщика
              </Button>
            )}
          </div>

          {decisions.length > 0 && (
            <>
              <p className="mt-6 text-caption font-semibold uppercase text-text-secondary">Решения Policy Engine</p>
              <div className="mt-2 flex flex-col gap-2" data-testid="policy-decisions">
                {decisions.map((decision) => (
                  <p key={decision.id} className="text-caption text-text-secondary">
                    {decision.allowed ? "Разрешено" : "Запрещено"} · правило {decision.rule}: {decision.reason}
                  </p>
                ))}
              </div>
            </>
          )}

          <p className="mt-6 text-caption font-semibold uppercase text-text-secondary">Журнал</p>
          <div className="mt-2 flex flex-col gap-1">
            {audit.map((event) => (
              <p key={event.id} className="text-caption text-text-secondary">
                {event.at.slice(0, 10)} · {CAMPAIGN_STATE_LABEL[event.from as keyof typeof CAMPAIGN_STATE_LABEL] ?? "создан"} →{" "}
                {CAMPAIGN_STATE_LABEL[event.to as keyof typeof CAMPAIGN_STATE_LABEL]}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
