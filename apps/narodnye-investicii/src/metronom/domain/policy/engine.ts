// Policy Engine (SPEC 4.2): отдельный модуль, deny by default. Сейчас реализованы правила 3, 4, 6.
import type { Money } from "@m/domain/types";
import type { Campaign } from "@m/domain/collect/types";
import { supplierFingerprint } from "@m/domain/collect/fingerprint";

export type PolicyRequest =
  | {
      kind: "supplier_payout";
      campaign: Campaign;
      stageId: string;
      amount: Money;
      recipientAccountId: string;
      authorConfirmed: boolean;
    }
  | { kind: "author_withdrawal"; campaign: Campaign; amount: Money; recipientAccountId: string }
  | { kind: string; campaign?: Campaign };

export type PolicyDecision = {
  id: string;
  at: string;
  requestKind: string;
  campaignId: string | null;
  allowed: boolean;
  /** Номер сработавшего правила 4.2; 0 — запрет по умолчанию (нет разрешающего правила). */
  rule: 0 | 3 | 4 | 6;
  reason: string;
};

type Verdict = Pick<PolicyDecision, "allowed" | "rule" | "reason">;

function judge(request: PolicyRequest): Verdict {
  const campaign = request.campaign;

  // Правило 6: флаг AML/антифрода или пауза → выплаты запрещены.
  if (campaign && (campaign.amlFlag || campaign.state === "paused")) {
    return { allowed: false, rule: 6, reason: "Сбор на паузе или с флагом AML/антифрода — выплаты заморожены." };
  }

  // Правило 4: деньги сбора на счёт автора — запрещено всегда.
  if (request.kind === "author_withdrawal") {
    return { allowed: false, rule: 4, reason: "Вывод денег сбора на счёт автора запрещён." };
  }
  if (request.kind === "supplier_payout" && "recipientAccountId" in request && campaign) {
    if (request.recipientAccountId === campaign.authorAccountId) {
      return { allowed: false, rule: 4, reason: "Получатель — счёт автора. Деньги сбора идут только поставщику." };
    }
  }

  // Правило 3: выплата поставщику.
  if (request.kind === "supplier_payout" && campaign && "stageId" in request) {
    const stage = campaign.stages.find((item) => item.id === request.stageId);
    if (campaign.state !== "paying_supplier") {
      return { allowed: false, rule: 3, reason: "Выплаты поставщику возможны только в состоянии paying_supplier." };
    }
    if (!campaign.supplier.verified) {
      return { allowed: false, rule: 3, reason: "Поставщик не прошёл проверку." };
    }
    if (!stage || stage.paid) {
      return { allowed: false, rule: 3, reason: "Этап сметы не найден или уже оплачен." };
    }
    if (request.amount > stage.amount) {
      return { allowed: false, rule: 3, reason: "Сумма больше строки сметы." };
    }
    if (request.recipientAccountId !== campaign.supplier.requisites.accountNumber) {
      return { allowed: false, rule: 3, reason: "Получатель не совпадает с реквизитами поставщика." };
    }
    if (campaign.publishedFingerprint !== supplierFingerprint(campaign.supplier)) {
      return { allowed: false, rule: 3, reason: "Поставщик или реквизиты менялись после публикации." };
    }
    if (!request.authorConfirmed) {
      return { allowed: false, rule: 3, reason: "Нет подтверждения автора." };
    }
    return { allowed: true, rule: 3, reason: "Поставщик проверен, сумма в пределах сметы, реквизиты не менялись, автор подтвердил." };
  }

  return { allowed: false, rule: 0, reason: "Нет разрешающего правила — запрет по умолчанию." };
}

export function evaluatePolicy(request: PolicyRequest, meta: { id: string; at: string }): PolicyDecision {
  return {
    id: meta.id,
    at: meta.at,
    requestKind: request.kind,
    campaignId: request.campaign?.id ?? null,
    ...judge(request),
  };
}
