// Конечный автомат сбора (SPEC 2.3). Чистые функции: состояние сбора + ваучеры + журнал меняются одной
// «транзакцией» (одним возвращаемым объектом); повторная команда с тем же commandId ничего не меняет.
import type { Money } from "@m/domain/types";
import {
  COMPLAINTS_THRESHOLD,
  type AuditEvent,
  type BackerNotification,
  type Campaign,
  type CampaignState,
  type Contribution,
  type PauseReason,
  type Refund,
  type Requisites,
  type Supplier,
  type SupplierPayment,
  type ZskStatus,
} from "@m/domain/collect/types";
import { supplierFingerprint } from "@m/domain/collect/fingerprint";
import { campaignRaised } from "@m/domain/collect/envelopes";
import { issueVoucher, refundVoucher, type Voucher } from "@m/domain/collect/voucher";
import { evaluatePolicy, type PolicyDecision } from "@m/domain/policy/engine";
import type { Review } from "@m/domain/collect/promises";

export type CollectState = {
  campaigns: Record<string, Campaign>;
  vouchers: Record<string, Voucher>;
  audit: AuditEvent[];
  policyDecisions: PolicyDecision[];
  notifications: BackerNotification[];
  payments: SupplierPayment[];
  refunds: Refund[];
  reviews: Review[];
  processedCommandIds: string[];
};

export const EMPTY_COLLECT_STATE: CollectState = {
  campaigns: {},
  vouchers: {},
  audit: [],
  policyDecisions: [],
  notifications: [],
  payments: [],
  refunds: [],
  reviews: [],
  processedCommandIds: [],
};

export type CommandMeta = { commandId: string; at: string };

export type CampaignCommand =
  | { type: "submit" }
  | { type: "approve" }
  | { type: "reject"; reason: string }
  | { type: "cancel" }
  | { type: "contribute"; contributionId: string; backerId: string; amount: Money }
  | { type: "deadline_reached" }
  | { type: "change_supplier"; supplier: Supplier }
  | { type: "change_requisites"; requisites: Requisites }
  | { type: "set_zsk"; party: "author" | "supplier"; status: ZskStatus }
  | { type: "complaint" }
  | { type: "moderator_flag" }
  | { type: "aml_flag" }
  | { type: "resume" }
  | { type: "refund_paused" }
  | { type: "start_payouts" }
  | { type: "pay_stage"; stageId: string; amount: Money; recipientAccountId: string; authorConfirmed: boolean }
  /** Возврат одного ваучера по запросу бэкера до погашения (SPEC 2.4), пока деньги ещё не ушли поставщику. */
  | { type: "refund_voucher"; voucherId: string; backerId: string };

export type CommandResult = { state: CollectState; error: string | null };

/** Состояния после публикации: здесь смена поставщика/реквизитов ставит сбор на паузу. */
const PUBLISHED: CampaignState[] = ["active", "goal_reached", "paying_supplier"];

/** Проверка поставщика по ИНН — заглушка: 10 или 12 цифр. */
export function checkSupplierByInn(inn: string): boolean {
  return /^(\d{10}|\d{12})$/.test(inn);
}

class Tx {
  campaign: Campaign;
  vouchers: Record<string, Voucher>;
  audit: AuditEvent[] = [];
  policyDecisions: PolicyDecision[] = [];
  notifications: BackerNotification[] = [];
  payments: SupplierPayment[] = [];
  refunds: Refund[] = [];
  private seq = 0;

  constructor(
    campaign: Campaign,
    vouchers: Record<string, Voucher>,
    readonly meta: CommandMeta,
  ) {
    this.campaign = campaign;
    this.vouchers = { ...vouchers };
  }

  id(kind: string) {
    this.seq += 1;
    return `${this.meta.commandId}:${kind}:${this.seq}`;
  }

  move(to: CampaignState, event: string) {
    const from = this.campaign.state;
    if (from === to) return;
    this.campaign = { ...this.campaign, state: to };
    this.audit.push({
      id: this.id("audit"),
      tenantId: this.campaign.tenantId,
      entity: "campaign",
      entityId: this.campaign.id,
      from,
      to,
      event,
      at: this.meta.at,
      commandId: this.meta.commandId,
    });
  }

  notifyBackers(text: string) {
    const backers = new Set(this.campaign.contributions.filter((item) => !item.refunded).map((item) => item.backerId));
    for (const backerId of backers) {
      this.notifications.push({ backerId, campaignId: this.campaign.id, text, at: this.meta.at });
    }
  }

  pause(reason: PauseReason) {
    const reasons = this.campaign.pauseReasons.includes(reason)
      ? this.campaign.pauseReasons
      : [...this.campaign.pauseReasons, reason];
    if (this.campaign.state === "paused") {
      this.campaign = { ...this.campaign, pauseReasons: reasons };
      return;
    }
    this.campaign = { ...this.campaign, pauseReasons: reasons, pausedFrom: this.campaign.state };
    this.move("paused", `pause:${reason}`);
    this.notifyBackers("Сбор приостановлен на проверку: приём взносов и выплаты заморожены. Деньги в сохранности.");
  }

  refundAll(event: string) {
    this.move("refunding", event);
    this.campaign = {
      ...this.campaign,
      contributions: this.campaign.contributions.map((item) => {
        if (item.refunded) return item;
        this.refunds.push({ contributionId: item.id, backerId: item.backerId, amount: item.amount, at: this.meta.at });
        return { ...item, refunded: true };
      }),
    };
    for (const voucher of Object.values(this.vouchers)) {
      if (voucher.campaignId !== this.campaign.id || voucher.state !== "issued") continue;
      const result = refundVoucher(voucher);
      if (result.ok) {
        this.vouchers[voucher.id] = result.value;
        this.audit.push({
          id: this.id("audit"),
          tenantId: voucher.tenantId,
          entity: "voucher",
          entityId: voucher.id,
          from: voucher.state,
          to: result.value.state,
          event,
          at: this.meta.at,
          commandId: this.meta.commandId,
        });
      }
    }
    this.notifyRefunded();
    this.move("refunded", "refunds_completed");
  }

  private notifyRefunded() {
    for (const refund of this.refunds) {
      this.notifications.push({
        backerId: refund.backerId,
        campaignId: this.campaign.id,
        text: `Взнос ${refund.amount} ₽ возвращён.`,
        at: this.meta.at,
      });
    }
  }
}

function step(tx: Tx, command: CampaignCommand): string | null {
  const c = tx.campaign;
  const published = PUBLISHED.includes(c.state);

  switch (command.type) {
    case "submit":
      if (c.state !== "draft") return "Отправить на модерацию можно только черновик.";
      tx.move("moderation", "submit");
      return null;

    case "approve": {
      if (c.state !== "moderation") return "Одобрить можно только сбор на модерации.";
      const problems: string[] = [];
      if (!c.supplier.verified || !checkSupplierByInn(c.supplier.inn)) problems.push("поставщик не проверен");
      if (c.supplier.zsk !== "green") problems.push("статус ЗСК поставщика не green");
      if (c.stages.length === 0 || c.stages.some((stage) => stage.amount <= 0)) problems.push("смета не заполнена");
      if (c.reward.kind !== "goods") problems.push("тип награды не товарный");
      if (problems.length > 0) return `Нельзя опубликовать: ${problems.join(", ")}.`;
      tx.campaign = { ...c, publishedFingerprint: supplierFingerprint(c.supplier) };
      tx.move("active", "approve");
      return null;
    }

    case "reject":
      if (c.state !== "moderation") return "Отклонить можно только сбор на модерации.";
      tx.move("rejected", `reject:${command.reason}`);
      return null;

    case "cancel":
      if (c.state !== "active") return "Отменить можно только активный сбор.";
      if (c.contributions.length > 0) return "Отменить можно только до первого взноса.";
      tx.move("cancelled", "cancel");
      return null;

    case "contribute": {
      if (c.state !== "active") return "Взносы принимаются только в активном сборе.";
      if (command.amount < c.reward.unitPrice) return "Взнос меньше стоимости одной награды.";
      const contribution: Contribution = {
        id: command.contributionId,
        backerId: command.backerId,
        amount: command.amount,
        at: tx.meta.at,
        refunded: false,
      };
      tx.campaign = { ...c, contributions: [...c.contributions, contribution] };
      const count = Math.floor(command.amount / c.reward.unitPrice);
      for (let index = 0; index < count; index += 1) {
        const voucher = issueVoucher({
          id: `${contribution.id}:v${index + 1}`,
          tenantId: c.tenantId,
          campaignId: c.id,
          contributionId: contribution.id,
          backerId: command.backerId,
          title: c.reward.title,
          unitPrice: c.reward.unitPrice,
          unitCost: c.reward.unitCost,
          deadline: c.reward.deadline,
        });
        tx.vouchers[voucher.id] = voucher;
      }
      if (campaignRaised(tx.campaign) >= c.goalAmount) tx.move("goal_reached", "goal_reached");
      return null;
    }

    case "deadline_reached":
      if (c.state !== "active") return "Дедлайн обрабатывается только для активного сбора.";
      if (campaignRaised(c) >= c.goalAmount) {
        tx.move("goal_reached", "deadline_goal_reached");
        return null;
      }
      tx.move("failed", "deadline_shortfall");
      tx.refundAll("auto_refund_shortfall");
      return null;

    case "change_supplier":
      tx.campaign = { ...c, supplier: command.supplier };
      if (published) tx.pause("supplier_changed");
      return null;

    case "change_requisites":
      tx.campaign = { ...c, supplier: { ...c.supplier, requisites: command.requisites } };
      if (published) tx.pause("requisites_changed");
      return null;

    case "set_zsk":
      tx.campaign =
        command.party === "author"
          ? { ...c, authorZsk: command.status }
          : { ...c, supplier: { ...c.supplier, zsk: command.status } };
      if (command.status === "red" && published) tx.pause("zsk_red");
      return null;

    case "complaint":
      tx.campaign = { ...c, complaints: c.complaints + 1 };
      if (tx.campaign.complaints >= COMPLAINTS_THRESHOLD && published) tx.pause("complaints");
      return null;

    case "moderator_flag":
      if (!published && c.state !== "paused") return "Флаг модератора ставится только опубликованному сбору.";
      tx.pause("moderator_flag");
      return null;

    case "aml_flag":
      tx.campaign = { ...c, amlFlag: true };
      if (published) tx.pause("aml_flag");
      return null;

    case "resume": {
      if (c.state !== "paused") return "Возобновить можно только сбор на паузе.";
      if (c.amlFlag) return "Флаг AML не снят.";
      if (c.authorZsk === "red" || c.supplier.zsk === "red") return "Статус ЗСК red.";
      // Модератор перепроверил поставщика и реквизиты — они становятся новой точкой отсчёта.
      tx.campaign = { ...c, pauseReasons: [], pausedFrom: null, publishedFingerprint: supplierFingerprint(c.supplier) };
      tx.move("active", "resume");
      if (campaignRaised(tx.campaign) >= c.goalAmount) tx.move("goal_reached", "goal_reached");
      return null;
    }

    case "refund_paused":
      if (c.state !== "paused") return "Возврат из паузы возможен только для сбора на паузе.";
      tx.refundAll("refund_after_pause");
      return null;

    case "start_payouts":
      if (c.state !== "goal_reached") return "Выплаты начинаются только после достижения цели.";
      tx.move("paying_supplier", "start_payouts");
      return null;

    case "refund_voucher": {
      if (c.state !== "active" && c.state !== "paused") return "Вернуть деньги можно, пока сбор идёт или на паузе.";
      const voucher = tx.vouchers[command.voucherId];
      if (!voucher || voucher.campaignId !== c.id) return "Ваучер не найден.";
      if (voucher.backerId !== command.backerId) return "Ваучер именной: вернуть может только владелец.";
      const refunded = refundVoucher(voucher);
      if (!refunded.ok) return refunded.error;
      if (voucher.state === "refunded") return null;
      tx.vouchers[voucher.id] = refunded.value;
      tx.audit.push({
        id: tx.id("audit"),
        tenantId: voucher.tenantId,
        entity: "voucher",
        entityId: voucher.id,
        from: voucher.state,
        to: "refunded",
        event: "refund_on_request",
        at: tx.meta.at,
        commandId: tx.meta.commandId,
      });
      const siblingsOpen = Object.values(tx.vouchers).some(
        (item) => item.contributionId === voucher.contributionId && item.state !== "refunded",
      );
      tx.campaign = {
        ...c,
        contributions: c.contributions.map((item) =>
          item.id === voucher.contributionId
            ? { ...item, amount: item.amount - voucher.unitPrice, refunded: !siblingsOpen }
            : item,
        ),
      };
      tx.refunds.push({ contributionId: voucher.contributionId, backerId: voucher.backerId, amount: voucher.unitPrice, at: tx.meta.at });
      tx.notifications.push({
        backerId: voucher.backerId,
        campaignId: c.id,
        text: `Возврат ${voucher.unitPrice} ₽ по ваучеру «${voucher.title}» оформлен.`,
        at: tx.meta.at,
      });
      return null;
    }

    case "pay_stage": {
      const decision = evaluatePolicy(
        {
          kind: "supplier_payout",
          campaign: c,
          stageId: command.stageId,
          amount: command.amount,
          recipientAccountId: command.recipientAccountId,
          authorConfirmed: command.authorConfirmed,
        },
        { id: tx.id("policy"), at: tx.meta.at },
      );
      tx.policyDecisions.push(decision);
      if (!decision.allowed) return `Policy Engine, правило ${decision.rule}: ${decision.reason}`;
      tx.payments.push({
        id: tx.id("payment"),
        campaignId: c.id,
        stageId: command.stageId,
        amount: command.amount,
        supplierId: c.supplier.id,
        at: tx.meta.at,
      });
      tx.campaign = {
        ...c,
        stages: c.stages.map((stage) => (stage.id === command.stageId ? { ...stage, paid: true } : stage)),
      };
      tx.notifyBackers(`Поставщику оплачено: этап «${c.stages.find((stage) => stage.id === command.stageId)?.title ?? ""}».`);
      if (tx.campaign.stages.every((stage) => stage.paid)) tx.move("fulfilled", "all_stages_paid");
      return null;
    }
  }
}

function commit(state: CollectState, tx: Tx, commandId: string): CollectState {
  return {
    campaigns: { ...state.campaigns, [tx.campaign.id]: tx.campaign },
    vouchers: tx.vouchers,
    audit: [...state.audit, ...tx.audit],
    policyDecisions: [...state.policyDecisions, ...tx.policyDecisions],
    notifications: [...state.notifications, ...tx.notifications],
    payments: [...state.payments, ...tx.payments],
    refunds: [...state.refunds, ...tx.refunds],
    reviews: state.reviews,
    processedCommandIds: [...state.processedCommandIds, commandId],
  };
}

export type NewCampaign = Omit<Campaign, "state" | "publishedFingerprint" | "pauseReasons" | "pausedFrom" | "contributions" | "complaints" | "amlFlag">;

export function createCampaign(state: CollectState, campaign: NewCampaign, meta: CommandMeta): CommandResult {
  if (state.processedCommandIds.includes(meta.commandId)) return { state, error: null };
  if (state.campaigns[campaign.id]) return { state, error: "Сбор с таким id уже есть." };
  const draft: Campaign = {
    ...campaign,
    state: "draft",
    publishedFingerprint: null,
    pauseReasons: [],
    pausedFrom: null,
    contributions: [],
    complaints: 0,
    amlFlag: false,
  };
  const tx = new Tx(draft, state.vouchers, meta);
  tx.audit.push({
    id: tx.id("audit"),
    tenantId: draft.tenantId,
    entity: "campaign",
    entityId: draft.id,
    from: "",
    to: "draft",
    event: "create",
    at: meta.at,
    commandId: meta.commandId,
  });
  return { state: commit(state, tx, meta.commandId), error: null };
}

/**
 * Применяет команду к сбору атомарно: либо все изменения (состояние, ваучеры, журнал, решения Policy Engine)
 * попадают в новое состояние, либо ничего (кроме записанного решения Policy Engine при отказе).
 */
export function applyCampaignCommand(
  state: CollectState,
  campaignId: string,
  command: CampaignCommand,
  meta: CommandMeta,
): CommandResult {
  if (state.processedCommandIds.includes(meta.commandId)) return { state, error: null };
  const campaign = state.campaigns[campaignId];
  if (!campaign) return { state, error: "Сбор не найден." };

  const tx = new Tx(campaign, state.vouchers, meta);
  const error = step(tx, command);
  if (error === null) return { state: commit(state, tx, meta.commandId), error: null };

  // Отказ: состояние сбора не меняется, но решение Policy Engine обязательно попадает в журнал.
  if (tx.policyDecisions.length === 0) return { state, error };
  return {
    state: {
      ...state,
      policyDecisions: [...state.policyDecisions, ...tx.policyDecisions],
      processedCommandIds: [...state.processedCommandIds, meta.commandId],
    },
    error,
  };
}

/** Обновляет ваучер в состоянии (погашение/возврат по запросу) с записью в журнал. */
export function updateVoucher(state: CollectState, next: Voucher, event: string, meta: CommandMeta): CollectState {
  if (state.processedCommandIds.includes(meta.commandId)) return state;
  const prev = state.vouchers[next.id];
  if (!prev) return state;
  return {
    ...state,
    vouchers: { ...state.vouchers, [next.id]: next },
    audit:
      prev.state === next.state
        ? state.audit
        : [
            ...state.audit,
            {
              id: `${meta.commandId}:audit:1`,
              tenantId: next.tenantId,
              entity: "voucher",
              entityId: next.id,
              from: prev.state,
              to: next.state,
              event,
              at: meta.at,
              commandId: meta.commandId,
            },
          ],
    processedCommandIds: [...state.processedCommandIds, meta.commandId],
  };
}

/** Отзыв оставляет только бэкер, получивший награду (SPEC 2.6). */
export function addReview(state: CollectState, input: { voucherId: string; backerId: string; text: string }, meta: CommandMeta): CommandResult {
  if (state.processedCommandIds.includes(meta.commandId)) return { state, error: null };
  const voucher = state.vouchers[input.voucherId];
  if (!voucher || voucher.backerId !== input.backerId) return { state, error: "Ваучер не найден." };
  if (voucher.state !== "redeemed") return { state, error: "Отзыв можно оставить после получения награды." };
  if (state.reviews.some((review) => review.voucherId === voucher.id)) return { state, error: "Отзыв по этой награде уже есть." };
  const text = input.text.trim();
  if (text.length < 3) return { state, error: "Напишите пару слов." };
  return {
    state: {
      ...state,
      reviews: [...state.reviews, { id: `${meta.commandId}:review`, campaignId: voucher.campaignId, voucherId: voucher.id, backerId: voucher.backerId, text, at: meta.at }],
      processedCommandIds: [...state.processedCommandIds, meta.commandId],
    },
    error: null,
  };
}
