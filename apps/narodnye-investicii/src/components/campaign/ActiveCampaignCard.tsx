import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { CAMPAIGN_STATE_LABEL, campaignProgress } from "@/lib/campaignView";
import { formatRub } from "@/lib/format";
import type { Campaign } from "@m/domain/collect/types";

const NEXT_STEP: Partial<Record<Campaign["state"], string>> = {
  moderation: "Ждёт модерации",
  goal_reached: "Цель собрана: подтвердите этап оплаты поставщику",
  paying_supplier: "Подтвердите следующий этап оплаты поставщику",
  paused: "Сбор на паузе — нужна проверка",
};

/** Карточка сбора на «Сегодня» и в «Целях» (SPEC 2.8). */
export function ActiveCampaignCard({ campaign, href }: { campaign: Campaign; href: string }) {
  const { raised, backers, barPercent, percent } = campaignProgress(campaign);
  const next = NEXT_STEP[campaign.state];
  return (
    <Link href={href} data-testid="campaign-card">
      <Card>
        <div className="flex items-center justify-between">
          <span className="text-caption font-semibold uppercase text-primary">Предзаказ</span>
          <span className="text-caption text-text-secondary">{CAMPAIGN_STATE_LABEL[campaign.state]}</span>
        </div>
        <p className="mt-2 text-card-title text-ink">{campaign.title}</p>
        <div className="mt-3 h-2 rounded-full bg-white">
          <div className="h-2 rounded-full bg-accent" style={{ width: `${barPercent}%` }} />
        </div>
        <p className="mt-2 text-caption text-text-secondary">
          {formatRub(raised)} из {formatRub(campaign.goalAmount)} · {percent}% · {backers} бэкеров
        </p>
        {next && <p className="mt-2 text-caption font-semibold text-ink">{next} ›</p>}
      </Card>
    </Link>
  );
}
