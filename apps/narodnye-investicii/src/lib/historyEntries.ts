import type { BusinessProfile } from "@/types";
import type { Campaign } from "@m/domain/collect/types";

export type HistoryEntryKind = "donation" | "payment" | "fund-payout";

export interface HistoryEntry {
  id: string;
  kind: HistoryEntryKind;
  title: string;
  subtitle: string;
  amount: number;
  date: string;
  campaignId: string | null;
}

export function buildHistoryEntries(profile: BusinessProfile, campaigns: Campaign[]): HistoryEntry[] {
  const entries: HistoryEntry[] = [];

  for (const campaign of campaigns) {
    campaign.contributions.slice(0, 5).forEach((contribution, i) => {
      entries.push({
        id: contribution.id,
        kind: "donation",
        title: contribution.refunded ? `Взнос бэкера №${i + 1} возвращён` : `Бэкер №${i + 1} поддержал(а) сбор`,
        subtitle: campaign.title,
        amount: contribution.amount,
        date: contribution.at.slice(0, 10),
        campaignId: campaign.id,
      });
    });
  }

  entries.push({
    id: "last-transaction",
    kind: "payment",
    title: `Оплата через ${profile.lastTransaction.viaProduct}`,
    subtitle: `Скидка донатеру −${profile.lastTransaction.discountPercent}%`,
    amount: profile.lastTransaction.amount,
    date: profile.lastTransaction.date,
    campaignId: null,
  });

  for (const entry of profile.stabilityFundHistory) {
    entries.push({
      id: `fund-${entry.vendor}-${entry.date}`,
      kind: "fund-payout",
      title: `Банк оплатил «${entry.vendor}» напрямую`,
      subtitle: "Из Фонда стабильности",
      amount: entry.amount,
      date: entry.date,
      campaignId: null,
    });
  }

  return entries.sort((a, b) => (a.date < b.date ? 1 : -1));
}
