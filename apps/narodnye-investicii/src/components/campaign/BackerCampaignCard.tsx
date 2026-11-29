import { Card } from "@/components/ui/Card";
import { backersLabel } from "@/lib/campaignView";
import { formatDate, formatRub } from "@/lib/format";
import type { BackerCampaignView } from "@m/domain/access/access";
import type { PromiseHistory } from "@m/domain/collect/promises";

export const REFUND_TERMS =
  "Если сбор не наберёт сумму к сроку — деньги вернутся всем автоматически. До оплаты поставщику можно вернуть деньги по своему ваучеру в «Мои награды». Деньги сбора не поступают на счёт продавца: они идут поставщику по смете.";

/**
 * Карточка сбора для бэкера (SPEC 2.6). Только разрешённые поля: продавец, цель, смета без реквизитов,
 * поставщик (название), награды и сроки, прогресс, История обещаний, условия возврата.
 * Нельзя: статус и показатели Метронома, выручка, остатки, рейтинг «устойчивости», реквизиты.
 */
export function BackerCampaignCard({
  campaign,
  seller,
  history,
}: {
  /** Только проекция для витрины: реквизитов, ИНН и взносов других бэкеров в ней нет. */
  campaign: BackerCampaignView;
  seller: { name: string; legalName: string };
  history?: PromiseHistory;
}) {
  const raised = campaign.raised;
  const backers = campaign.backersCount;
  const percent = campaign.goalAmount > 0 ? Math.round((raised / campaign.goalAmount) * 100) : 0;
  const barPercent = Math.min(100, percent);
  return (
    <div className="flex flex-col gap-3" data-testid="backer-card">
      <div>
        <p className="text-caption text-text-secondary">
          {seller.name} · {seller.legalName}
        </p>
        <h1 className="mt-1 text-h1 text-ink">{campaign.title}</h1>
      </div>

      <Card>
        <div className="h-2 rounded-full bg-white">
          <div className="h-2 rounded-full bg-accent" style={{ width: `${barPercent}%` }} />
        </div>
        <p className="mt-2 text-caption text-text-secondary">
          {formatRub(raised)} из {formatRub(campaign.goalAmount)} · {percent}% · {backersLabel(backers)} · до {formatDate(campaign.deadline)}
        </p>
      </Card>

      <Card>
        <p className="text-caption uppercase text-text-secondary">Награда</p>
        <p className="mt-1 text-body font-semibold text-ink">{campaign.reward.title}</p>
        <p className="mt-1 text-caption text-text-secondary">
          {formatRub(campaign.reward.unitPrice)} · выдача до {formatDate(campaign.reward.deadline)} · именной ваучер с QR
        </p>
      </Card>

      <Card>
        <p className="text-caption uppercase text-text-secondary">Смета · поставщик {campaign.supplierName}</p>
        {campaign.stages.map((stage) => (
          <p key={stage.id} className="mt-1 flex justify-between text-body text-ink">
            <span>{stage.title}</span>
            <span>{formatRub(stage.amount)}</span>
          </p>
        ))}
      </Card>

      {history && (
        <Card>
          <p className="text-caption uppercase text-text-secondary">История обещаний</p>
          <p className="mt-1 text-body text-ink">
            Завершённых сборов: {history.completedCampaigns} · наград выдано в срок: {history.vouchersRedeemedOnTime} из {history.vouchersTotal}
          </p>
          {history.reviews.slice(0, 3).map((review) => (
            <p key={review.id} className="mt-2 text-caption text-text-secondary">
              «{review.text}» — получил(а) награду
            </p>
          ))}
        </Card>
      )}

      <p className="text-caption text-text-secondary">Условия возврата: {REFUND_TERMS}</p>
    </div>
  );
}
