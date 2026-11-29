// Связь сбора с ядром Метронома (SPEC 2.5): конверты «Награды бэкерам» и «Налог со сбора».
// Ядро ведёт один реестр обязательств: награды всех сборов бизнеса лежат в обязательстве `backers`
// (конверт `env_backers`), налог со сборов — в `campaign_tax` (конверт `env_campaign_tax`).
import type { CashEvent, DemoState, Money, Obligation, SourceRef } from "@m/domain/types";
import type { Campaign } from "@m/domain/collect/types";
import type { Voucher } from "@m/domain/collect/voucher";

export type TaxSettings = { regime: "usn6" } | { regime: "npd"; npdRate: number };

export function taxRate(settings: TaxSettings): number {
  return settings.regime === "usn6" ? 0.06 : settings.npdRate;
}

export const REWARDS_ENVELOPE_TITLE = "Награды бэкерам";
export const TAX_ENVELOPE_TITLE = "Налог со сбора";
export const REWARDS_OBLIGATION_ID = "backers";
export const REWARDS_ENVELOPE_ID = "env_backers";
export const TAX_OBLIGATION_ID = "campaign_tax";
export const TAX_ENVELOPE_ID = "env_campaign_tax";

export function campaignRaised(campaign: Campaign): Money {
  return campaign.contributions.filter((item) => !item.refunded).reduce((sum, item) => sum + item.amount, 0);
}

export type CollectLedger = {
  rewards: { amount: Money; openVouchers: number; dueDate: string | null };
  tax: { amount: Money; base: Money; rate: number; dueDate: string | null };
  cashEvents: CashEvent[];
  campaignTitles: string[];
};

const SOURCE: SourceRef = { id: "src_collect", type: "crowdfunding", title: "Сборы «Народный предзаказ»", capturedAt: "2026-08-12T09:00:00.000Z" };

/** Что ядро должно держать в конвертах по всем сборам одного бизнеса (tenant). */
export function buildCollectLedger(campaigns: Campaign[], vouchers: Voucher[], tax: TaxSettings): CollectLedger {
  const ids = new Set(campaigns.map((campaign) => campaign.id));
  const own = vouchers.filter((voucher) => ids.has(voucher.campaignId));
  const open = own.filter((voucher) => voucher.state === "issued");
  const base = campaigns.reduce((sum, campaign) => sum + campaignRaised(campaign), 0);
  const rate = taxRate(tax);
  const deadlines = campaigns.filter((campaign) => campaignRaised(campaign) > 0).map((campaign) => campaign.deadline).sort();

  return {
    rewards: {
      amount: open.reduce((sum, voucher) => sum + voucher.unitCost, 0),
      openVouchers: open.length,
      dueDate: open.map((voucher) => voucher.deadline).sort().at(-1) ?? null,
    },
    tax: { amount: Math.round(base * rate), base, rate, dueDate: deadlines.at(-1) ?? null },
    // Компенсация 50% за погашенный ваучер — поступление в прогнозе.
    cashEvents: own
      .filter((voucher) => voucher.compensation !== null)
      .map((voucher) => ({
        id: `compensation_${voucher.id}`,
        date: voucher.compensation!.at.slice(0, 10),
        amount: voucher.compensation!.amount,
        kind: "forecast" as const,
        label: `Компенсация ВТБ 50% по ваучеру «${voucher.title}»`,
        source: SOURCE,
      })),
    campaignTitles: campaigns.filter((campaign) => campaignRaised(campaign) > 0).map((campaign) => campaign.title),
  };
}

function dueLabel(isoDate: string | null) {
  return isoDate ? `до ${isoDate.split("-").reverse().join(".")}` : "без даты";
}

/**
 * Записывает реестр сборов в данные Метронома. Идемпотентно: повторный вызов с тем же реестром даёт тот же результат.
 * Пересчёт Safe-to-Spend делает вызывающий код ядра.
 */
export function applyCollectLedger<T extends Pick<DemoState, "obligations" | "envelopes" | "cashEvents" | "campaignCommittedSlice">>(
  core: T,
  ledger: CollectLedger,
): T {
  const rewards: Obligation = {
    id: REWARDS_OBLIGATION_ID,
    category: "backer",
    title: REWARDS_ENVELOPE_TITLE,
    amount: ledger.rewards.amount,
    dueDate: ledger.rewards.dueDate,
    status: "confirmed",
    priority: "important",
    sourceSummary: `Себестоимость ${ledger.rewards.openVouchers} невыданных наград: ${ledger.campaignTitles.join(", ") || "нет сборов"}`,
    sources: [SOURCE],
  };
  const tax: Obligation = {
    id: TAX_OBLIGATION_ID,
    category: "tax",
    title: TAX_ENVELOPE_TITLE,
    amount: ledger.tax.amount,
    dueDate: ledger.tax.dueDate,
    status: "confirmed",
    priority: "critical",
    sourceSummary: `${Math.round(ledger.tax.rate * 1000) / 10}% от ${ledger.tax.base} ₽ взносов`,
    sources: [SOURCE],
  };

  const obligations = [
    ...core.obligations.filter((item) => item.id !== REWARDS_OBLIGATION_ID && item.id !== TAX_OBLIGATION_ID),
    rewards,
    tax,
  ];

  const rewardsEnvelope = {
    id: REWARDS_ENVELOPE_ID,
    title: REWARDS_ENVELOPE_TITLE,
    targetAmount: rewards.amount,
    protectedAmount: rewards.amount,
    dueLabel: dueLabel(rewards.dueDate),
    obligationIds: [REWARDS_OBLIGATION_ID],
    mode: "logical_only" as const,
    statusLabel: "Обеспечен",
  };
  const taxEnvelope = {
    ...rewardsEnvelope,
    id: TAX_ENVELOPE_ID,
    title: TAX_ENVELOPE_TITLE,
    targetAmount: tax.amount,
    protectedAmount: tax.amount,
    dueLabel: dueLabel(tax.dueDate),
    obligationIds: [TAX_OBLIGATION_ID],
  };
  const hasRewardsSlot = core.envelopes.some((envelope) => envelope.id === REWARDS_ENVELOPE_ID);
  const envelopes = [
    ...core.envelopes
      .filter((envelope) => envelope.id !== TAX_ENVELOPE_ID)
      .map((envelope) => (envelope.id === REWARDS_ENVELOPE_ID ? { ...envelope, ...rewardsEnvelope } : envelope)),
    ...(hasRewardsSlot ? [] : [rewardsEnvelope]),
    taxEnvelope,
  ];

  return {
    ...core,
    obligations,
    envelopes,
    cashEvents: [...core.cashEvents.filter((event) => !event.id.startsWith("compensation_")), ...ledger.cashEvents],
    campaignCommittedSlice: rewards.amount,
  };
}
