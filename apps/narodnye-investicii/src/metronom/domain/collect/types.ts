// Модуль «Сбор» (SPEC 2.3–2.5). Чистые типы, без React и хранилища.
import type { Money } from "@m/domain/types";

export type CampaignState =
  | "draft"
  | "moderation"
  | "active"
  | "goal_reached"
  | "paying_supplier"
  | "fulfilled"
  | "paused"
  | "failed"
  | "refunding"
  | "refunded"
  | "rejected"
  | "cancelled";

export type ZskStatus = "green" | "yellow" | "red";

export type Requisites = { accountNumber: string; bik: string };

export type Supplier = {
  id: string;
  name: string;
  inn: string;
  verified: boolean;
  zsk: ZskStatus;
  requisites: Requisites;
};

export type CampaignStage = { id: string; title: string; amount: Money; paid: boolean };

export type RewardKind = "goods" | "service" | "money";

export type Reward = {
  kind: RewardKind;
  title: string;
  unitPrice: Money; // взнос бэкера за одну награду
  unitCost: Money; // себестоимость награды для автора
  deadline: string; // ISO-дата выдачи
};

export type Contribution = {
  id: string;
  backerId: string;
  amount: Money;
  at: string;
  refunded: boolean;
};

export type PauseReason =
  | "supplier_changed"
  | "requisites_changed"
  | "zsk_red"
  | "complaints"
  | "moderator_flag"
  | "aml_flag";

export type Campaign = {
  id: string;
  tenantId: string;
  authorId: string;
  authorAccountId: string;
  title: string;
  goalAmount: Money;
  deadline: string;
  state: CampaignState;
  supplier: Supplier;
  /** Отпечаток поставщика и реквизитов на момент публикации (moderation → active). */
  publishedFingerprint: string | null;
  authorZsk: ZskStatus;
  complaints: number;
  amlFlag: boolean;
  pauseReasons: PauseReason[];
  pausedFrom: CampaignState | null;
  reward: Reward;
  stages: CampaignStage[];
  contributions: Contribution[];
};

export type AuditEvent = {
  id: string;
  tenantId: string;
  entity: "campaign" | "voucher";
  entityId: string;
  from: string;
  to: string;
  event: string;
  at: string;
  commandId: string;
};

export type BackerNotification = { backerId: string; campaignId: string; text: string; at: string };

export type SupplierPayment = { id: string; campaignId: string; stageId: string; amount: Money; supplierId: string; at: string };

export type Refund = { contributionId: string; backerId: string; amount: Money; at: string };

export const COMPLAINTS_THRESHOLD = 3;
export const FIRST_CAMPAIGN_LIMIT: Money = 300_000;
