// Связь сбора с ядром Метронома (SPEC 2.5): конверты «Награды бэкерам» и «Налог со сбора».
import type { CashEvent, Envelope, Money, Obligation } from "@m/domain/types";
import type { Campaign } from "@m/domain/collect/types";
import type { Voucher } from "@m/domain/collect/voucher";

export type TaxSettings = { regime: "usn6" } | { regime: "npd"; npdRate: number };

export function taxRate(settings: TaxSettings): number {
  return settings.regime === "usn6" ? 0.06 : settings.npdRate;
}

export const REWARDS_ENVELOPE_TITLE = "Награды бэкерам";
export const TAX_ENVELOPE_TITLE = "Налог со сбора";

export function campaignRaised(campaign: Campaign): Money {
  return campaign.contributions.filter((item) => !item.refunded).reduce((sum, item) => sum + item.amount, 0);
}

export type CampaignLedgerEntries = { envelopes: Envelope[]; obligations: Obligation[]; cashEvents: CashEvent[] };

function dueLabel(isoDate: string) {
  return `до ${isoDate.split("-").reverse().join(".")}`;
}

/** Конверты, обязательства и прогнозные поступления, которые ядро создаёт по взносам сбора. */
export function buildCampaignLedger(campaign: Campaign, vouchers: Voucher[], tax: TaxSettings): CampaignLedgerEntries {
  const own = vouchers.filter((voucher) => voucher.campaignId === campaign.id);
  const open = own.filter((voucher) => voucher.state === "issued");
  const raised = campaignRaised(campaign);
  if (raised === 0 && own.length === 0) return { envelopes: [], obligations: [], cashEvents: [] };

  const rewardsAmount = open.reduce((sum, voucher) => sum + voucher.unitCost, 0);
  const rewardsDue = open.map((voucher) => voucher.deadline).sort().at(-1) ?? campaign.reward.deadline;
  const taxAmount = Math.round(raised * taxRate(tax));
  const rewardsId = `campaign_${campaign.id}_rewards`;
  const taxId = `campaign_${campaign.id}_tax`;
  const source = { id: `src_campaign_${campaign.id}`, type: "crowdfunding" as const, title: `Сбор «${campaign.title}»`, capturedAt: campaign.deadline };

  const obligations: Obligation[] = [
    {
      id: rewardsId,
      category: "backer",
      title: REWARDS_ENVELOPE_TITLE,
      amount: rewardsAmount,
      dueDate: rewardsDue,
      status: "confirmed",
      priority: "important",
      sourceSummary: `Себестоимость ${open.length} невыданных наград по сбору «${campaign.title}»`,
      sources: [source],
    },
    {
      id: taxId,
      category: "tax",
      title: TAX_ENVELOPE_TITLE,
      amount: taxAmount,
      dueDate: campaign.deadline,
      status: "confirmed",
      priority: "critical",
      sourceSummary: `${Math.round(taxRate(tax) * 1000) / 10}% от ${raised} ₽ взносов`,
      sources: [source],
    },
  ];

  const envelopes: Envelope[] = obligations.map((obligation) => ({
    id: `env_${obligation.id}`,
    title: obligation.title,
    targetAmount: obligation.amount,
    protectedAmount: obligation.amount,
    dueLabel: dueLabel(obligation.dueDate ?? campaign.deadline),
    obligationIds: [obligation.id],
    mode: "logical_only",
    statusLabel: "Обеспечен",
  }));

  // Компенсация 50% за погашенный ваучер — поступление в прогнозе.
  const cashEvents: CashEvent[] = own
    .filter((voucher) => voucher.compensation !== null)
    .map((voucher) => ({
      id: `compensation_${voucher.id}`,
      date: voucher.compensation!.at.slice(0, 10),
      amount: voucher.compensation!.amount,
      kind: "forecast",
      label: `Компенсация ВТБ 50% по ваучеру «${voucher.title}»`,
      source,
    }));

  return { envelopes, obligations, cashEvents };
}

/** Заменяет записи сбора в данных Метронома (идемпотентно: повторный вызов даёт тот же результат). */
export function upsertCampaignLedger<T extends { envelopes: Envelope[]; obligations: Obligation[]; cashEvents: CashEvent[] }>(
  core: T,
  campaignId: string,
  entries: CampaignLedgerEntries,
): T {
  const prefix = `campaign_${campaignId}_`;
  return {
    ...core,
    envelopes: [...core.envelopes.filter((item) => !item.id.startsWith(`env_${prefix}`)), ...entries.envelopes],
    obligations: [...core.obligations.filter((item) => !item.id.startsWith(prefix)), ...entries.obligations],
    cashEvents: [
      ...core.cashEvents.filter((item) => !(item.id.startsWith("compensation_") && item.source.id === `src_campaign_${campaignId}`)),
      ...entries.cashEvents,
    ],
  };
}
