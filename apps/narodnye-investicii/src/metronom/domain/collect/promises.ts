// «История обещаний» (SPEC 2.6) и уровни/лимит сбора (SPEC 2.7). Только данные сборов, без показателей Метронома.
import type { Money } from "@m/domain/types";
import { FIRST_CAMPAIGN_LIMIT, type Campaign } from "@m/domain/collect/types";
import type { Voucher } from "@m/domain/collect/voucher";

export type Review = { id: string; campaignId: string; voucherId: string; backerId: string; text: string; at: string };

export type PromiseHistory = {
  completedCampaigns: number;
  vouchersTotal: number;
  vouchersRedeemedOnTime: number;
  reviews: Review[];
};

export type CampaignLevel = { id: "novice" | "proven" | "reliable"; title: string; limit: Money; why: string };

export function buildPromiseHistory(campaigns: Campaign[], vouchers: Voucher[], reviews: Review[]): PromiseHistory {
  const completed = campaigns.filter((campaign) => campaign.state === "fulfilled");
  const ids = new Set(completed.map((campaign) => campaign.id));
  const own = vouchers.filter((voucher) => ids.has(voucher.campaignId) && voucher.state !== "refunded");
  const onTime = own.filter(
    (voucher) => voucher.state === "redeemed" && voucher.compensation !== null && voucher.compensation.at.slice(0, 10) <= voucher.deadline,
  );
  const redeemedIds = new Set(vouchers.filter((voucher) => voucher.state === "redeemed").map((voucher) => voucher.id));
  return {
    completedCampaigns: completed.length,
    vouchersTotal: own.length,
    vouchersRedeemedOnTime: onTime.length,
    // Отзывы только от тех, кто получил награду.
    reviews: reviews.filter((review) => redeemedIds.has(review.voucherId) && campaigns.some((c) => c.id === review.campaignId)),
  };
}

export function campaignLevel(history: PromiseHistory): CampaignLevel {
  const onTimeShare = history.vouchersTotal > 0 ? history.vouchersRedeemedOnTime / history.vouchersTotal : 0;
  if (history.completedCampaigns >= 3 && onTimeShare >= 0.9) {
    return { id: "reliable", title: "Надёжный", limit: 1_500_000, why: "3 и больше завершённых сборов, 90%+ наград выданы в срок." };
  }
  if (history.completedCampaigns >= 1 && onTimeShare >= 0.8) {
    return { id: "proven", title: "Проверенный", limit: 600_000, why: "Есть завершённый сбор, 80%+ наград выданы в срок." };
  }
  return {
    id: "novice",
    title: "Новичок",
    limit: FIRST_CAMPAIGN_LIMIT,
    why: "Пока нет завершённых сборов с наградами, выданными в срок. Лимит первого сбора — 300 000 ₽.",
  };
}
