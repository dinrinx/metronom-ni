import type { Campaign, CampaignState, PauseReason } from "@m/domain/collect/types";
import { campaignRaised } from "@m/domain/collect/envelopes";

export const CAMPAIGN_STATE_LABEL: Record<CampaignState, string> = {
  draft: "Черновик",
  moderation: "На модерации",
  active: "Идёт сбор",
  goal_reached: "Цель достигнута",
  paying_supplier: "Оплата поставщику",
  fulfilled: "Выполнен",
  paused: "На паузе",
  failed: "Не набрал",
  refunding: "Возврат бэкерам",
  refunded: "Деньги возвращены",
  rejected: "Отклонён",
  cancelled: "Отменён",
};

export const PAUSE_REASON_LABEL: Record<PauseReason, string> = {
  supplier_changed: "сменился поставщик после публикации",
  requisites_changed: "сменились реквизиты после публикации",
  zsk_red: "статус ЗСК red",
  complaints: "жалобы выше порога",
  moderator_flag: "флаг модератора",
  aml_flag: "флаг AML/антифрода",
};

/** «1 бэкер», «3 бэкера», «5 бэкеров». */
export function backersLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11 ? "бэкер" : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "бэкера" : "бэкеров";
  return `${count} ${word}`;
}

export function campaignProgress(campaign: Campaign) {
  const raised = campaignRaised(campaign);
  const backers = new Set(campaign.contributions.filter((item) => !item.refunded).map((item) => item.backerId)).size;
  const percent = campaign.goalAmount > 0 ? Math.round((raised / campaign.goalAmount) * 100) : 0;
  return { raised, backers, percent, barPercent: Math.min(100, percent) };
}
