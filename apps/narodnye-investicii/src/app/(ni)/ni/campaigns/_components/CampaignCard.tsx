import { Card } from "@/components/ui/Card";
import { CAMPAIGN_STATE_LABEL, backersLabel, campaignProgress } from "@/lib/campaignView";
import { formatRub } from "@/lib/format";
import type { Campaign } from "@m/domain/collect/types";

export function CampaignCard({ campaign }: { campaign: Campaign }) {
  const { raised, backers, percent, barPercent } = campaignProgress(campaign);

  return (
    <Card>
      <div className="flex items-center justify-between">
        <span className="text-caption font-semibold uppercase text-primary">Предзаказ</span>
        <span className="text-caption text-text-secondary" data-testid="campaign-state">
          {CAMPAIGN_STATE_LABEL[campaign.state]}
        </span>
      </div>
      <p className="mt-2 text-card-title text-ink">{campaign.title}</p>
      <p className="mt-1 text-caption text-text-secondary">Поставщик: {campaign.supplier.name}</p>

      <div className="mt-3 h-2 rounded-full bg-white">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${barPercent}%` }} />
      </div>
      <div className="mt-2 flex items-center justify-between text-caption text-text-secondary">
        <span>
          {formatRub(raised)} из {formatRub(campaign.goalAmount)}
        </span>
        <span>{percent}%</span>
      </div>

      <p className="mt-3 text-caption text-text-secondary">{backersLabel(backers)}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] text-ink">
          {campaign.reward.title} · {formatRub(campaign.reward.unitPrice)}
        </span>
      </div>
    </Card>
  );
}
