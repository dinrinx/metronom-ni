// Роли и границы данных (SPEC 1 п. 1, 5; 2.6). Чистые функции: кто какие экраны и какие записи видит.
import type { CollectState } from "@m/domain/collect/campaign";
import { campaignRaised } from "@m/domain/collect/envelopes";
import type { Campaign, CampaignState, Reward } from "@m/domain/collect/types";
import type { Voucher } from "@m/domain/collect/voucher";
import { STEP_PATHS } from "@m/lib/navigation/step-paths";

export type Role = "entrepreneur" | "backer";

/** Бэкеру доступна только витрина ВТБ Онлайн и его награды. Всё остальное — Метроном и кабинет автора. */
const BACKER_ROUTES = ["/backer"];

export function canAccessRoute(role: Role, pathname: string): boolean {
  const inBacker = BACKER_ROUTES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (role === "backer") return inBacker;
  // Предприниматель видит свой кабинет и витрину (предпросмотр «как бэкеры видят сбор»), но не чужие «Мои награды».
  return !(pathname === "/backer/rewards" || pathname.startsWith("/backer/rewards/"));
}

/** Все маршруты Метронома (для тестов изоляции роли «бэкер»). */
export const METRONOM_ROUTES = [...Object.values(STEP_PATHS), "/biz/plan", "/biz/purchase", "/biz/campaign/new", "/ni/campaigns", "/demo", "/api/llm"];

export type Access<T> = { ok: true; value: T } | { ok: false; error: "NOT_FOUND" | "FORBIDDEN" };

/** Бэкер видит только свои ваучеры. */
export function backerVouchers(collect: CollectState, backerId: string): Voucher[] {
  return Object.values(collect.vouchers).filter((voucher) => voucher.backerId === backerId);
}

export function getBackerVoucher(collect: CollectState, backerId: string, voucherId: string): Access<Voucher> {
  const voucher = collect.vouchers[voucherId];
  if (!voucher) return { ok: false, error: "NOT_FOUND" };
  if (voucher.backerId !== backerId) return { ok: false, error: "FORBIDDEN" };
  return { ok: true, value: voucher };
}

/** Предприниматель видит только сборы своего бизнеса (tenant). */
export function tenantCampaigns(collect: CollectState, tenantId: string): Campaign[] {
  return Object.values(collect.campaigns).filter((campaign) => campaign.tenantId === tenantId);
}

export function getTenantCampaign(collect: CollectState, tenantId: string, campaignId: string): Access<Campaign> {
  const campaign = collect.campaigns[campaignId];
  if (!campaign) return { ok: false, error: "NOT_FOUND" };
  if (campaign.tenantId !== tenantId) return { ok: false, error: "FORBIDDEN" };
  return { ok: true, value: campaign };
}

/**
 * Проекция сбора для витрины бэкера (SPEC 2.6): цель, смета без реквизитов, поставщик — только название,
 * награды и сроки, прогресс. Нет реквизитов, ИНН, счёта автора, tenant и взносов других бэкеров.
 */
export type BackerCampaignView = {
  id: string;
  title: string;
  goalAmount: number;
  deadline: string;
  state: CampaignState;
  supplierName: string;
  reward: Pick<Reward, "title" | "unitPrice" | "deadline">;
  stages: { id: string; title: string; amount: number }[];
  raised: number;
  backersCount: number;
};

export function toBackerCampaignView(
  campaign: Pick<Campaign, "title" | "goalAmount" | "deadline" | "supplier" | "reward" | "stages" | "contributions"> & { id?: string; state?: CampaignState },
): BackerCampaignView {
  const contributions = campaign.contributions.filter((item) => !item.refunded);
  return {
    id: campaign.id ?? "draft",
    title: campaign.title,
    goalAmount: campaign.goalAmount,
    deadline: campaign.deadline,
    state: campaign.state ?? "draft",
    supplierName: campaign.supplier.name,
    reward: { title: campaign.reward.title, unitPrice: campaign.reward.unitPrice, deadline: campaign.reward.deadline },
    stages: campaign.stages.map((stage) => ({ id: stage.id, title: stage.title, amount: stage.amount })),
    raised: campaignRaised(campaign as Campaign),
    backersCount: new Set(contributions.map((item) => item.backerId)).size,
  };
}
