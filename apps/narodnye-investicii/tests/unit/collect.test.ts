import { describe, expect, it } from "vitest";
import {
  EMPTY_COLLECT_STATE,
  applyCampaignCommand,
  createCampaign,
  type CampaignCommand,
  type CollectState,
} from "@m/domain/collect/campaign";
import { buildCollectLedger, REWARDS_ENVELOPE_TITLE, TAX_ENVELOPE_TITLE } from "@m/domain/collect/envelopes";
import { evaluatePolicy } from "@m/domain/policy/engine";
import { redeemVoucher, showVoucherQr } from "@m/domain/collect/voucher";

// Только синтетические данные.
const SUPPLIER = {
  id: "sup_1",
  name: "ООО «Обжарка-Синтетика»",
  inn: "7700000001",
  verified: true,
  zsk: "green" as const,
  requisites: { accountNumber: "40702810000000000001", bik: "044525000" },
};
const AUTHOR_ACCOUNT = "40802810000000000099";

let seq = 0;
const meta = () => ({ commandId: `cmd_${++seq}`, at: "2026-08-10T10:00:00.000Z" });

function run(state: CollectState, command: CampaignCommand) {
  const result = applyCampaignCommand(state, "c1", command, meta());
  return result;
}

function activeCampaign(goalAmount = 30_000): CollectState {
  let state = createCampaign(
    EMPTY_COLLECT_STATE,
    {
      id: "c1",
      tenantId: "biz_coffee",
      authorId: "author_1",
      authorAccountId: AUTHOR_ACCOUNT,
      title: "Кофемашина для точки",
      goalAmount,
      deadline: "2026-08-31",
      supplier: SUPPLIER,
      authorZsk: "green",
      reward: { kind: "goods", title: "10 капучино", unitPrice: 1_500, unitCost: 600, deadline: "2026-10-01" },
      stages: [
        { id: "st1", title: "Предоплата", amount: 20_000, paid: false },
        { id: "st2", title: "Доставка", amount: 10_000, paid: false },
      ],
    },
    meta(),
  ).state;
  state = run(state, { type: "submit" }).state;
  state = run(state, { type: "approve" }).state;
  expect(state.campaigns.c1?.state).toBe("active");
  return state;
}

function fundedForPayouts(): CollectState {
  let state = activeCampaign();
  state = run(state, { type: "contribute", contributionId: "k1", backerId: "b1", amount: 15_000 }).state;
  state = run(state, { type: "contribute", contributionId: "k2", backerId: "b2", amount: 15_000 }).state;
  expect(state.campaigns.c1?.state).toBe("goal_reached");
  return run(state, { type: "start_payouts" }).state;
}

describe("Policy Engine (SPEC 4.2)", () => {
  it("правило 3: выплата поставщику разрешена при соблюдении условий и запрещена сверх строки сметы", () => {
    const state = fundedForPayouts();
    const campaign = state.campaigns.c1!;
    const base = { kind: "supplier_payout", campaign, stageId: "st1", recipientAccountId: SUPPLIER.requisites.accountNumber, authorConfirmed: true } as const;

    const allowed = evaluatePolicy({ ...base, amount: 20_000 }, { id: "p1", at: "t" });
    expect(allowed).toMatchObject({ allowed: true, rule: 3 });

    const tooMuch = evaluatePolicy({ ...base, amount: 20_001 }, { id: "p2", at: "t" });
    expect(tooMuch).toMatchObject({ allowed: false, rule: 3 });

    const notConfirmed = evaluatePolicy({ ...base, amount: 20_000, authorConfirmed: false }, { id: "p3", at: "t" });
    expect(notConfirmed).toMatchObject({ allowed: false, rule: 3 });
  });

  it("правило 4: вывод денег сбора на счёт автора запрещён всегда", () => {
    const state = fundedForPayouts();
    const campaign = state.campaigns.c1!;

    expect(evaluatePolicy({ kind: "author_withdrawal", campaign, amount: 1, recipientAccountId: AUTHOR_ACCOUNT }, { id: "p", at: "t" }))
      .toMatchObject({ allowed: false, rule: 4 });

    const result = run(state, { type: "pay_stage", stageId: "st1", amount: 20_000, recipientAccountId: AUTHOR_ACCOUNT, authorConfirmed: true });
    expect(result.error).toMatch(/правило 4/);
    expect(result.state.campaigns.c1?.stages[0]?.paid).toBe(false);
    expect(result.state.policyDecisions.at(-1)).toMatchObject({ allowed: false, rule: 4 });
  });

  it("правило 6: флаг AML ставит сбор на паузу и запрещает выплаты", () => {
    let state = fundedForPayouts();
    state = run(state, { type: "aml_flag" }).state;
    expect(state.campaigns.c1?.state).toBe("paused");

    const result = run(state, { type: "pay_stage", stageId: "st1", amount: 20_000, recipientAccountId: SUPPLIER.requisites.accountNumber, authorConfirmed: true });
    expect(result.error).toMatch(/правило 6/);
    expect(result.state.policyDecisions.at(-1)).toMatchObject({ allowed: false, rule: 6 });
    expect(result.state.payments).toHaveLength(0);
  });

  it("deny by default: неизвестный запрос запрещён (правило 0)", () => {
    expect(evaluatePolicy({ kind: "new_recipient_payment" }, { id: "p", at: "t" })).toMatchObject({ allowed: false, rule: 0 });
  });
});

describe("Автомат сбора (SPEC 2.3)", () => {
  it("недобор к дедлайну → failed → refunding → refunded, возврат всем бэкерам, ваучеры возвращены", () => {
    let state = activeCampaign(100_000);
    state = run(state, { type: "contribute", contributionId: "k1", backerId: "b1", amount: 3_000 }).state;
    state = run(state, { type: "contribute", contributionId: "k2", backerId: "b2", amount: 1_500 }).state;

    state = run(state, { type: "deadline_reached" }).state;
    const campaign = state.campaigns.c1!;
    expect(campaign.state).toBe("refunded");
    expect(state.audit.filter((e) => e.entity === "campaign").map((e) => e.to).slice(-3)).toEqual(["failed", "refunding", "refunded"]);
    expect(state.refunds.map((r) => [r.backerId, r.amount])).toEqual([["b1", 3_000], ["b2", 1_500]]);
    expect(campaign.contributions.every((c) => c.refunded)).toBe(true);
    expect(Object.values(state.vouchers).every((v) => v.state === "refunded")).toBe(true);
    expect(new Set(state.notifications.map((n) => n.backerId))).toEqual(new Set(["b1", "b2"]));
  });

  it("смена реквизитов после публикации → paused, выплата отклонена, бэкеры уведомлены", () => {
    let state = fundedForPayouts();
    state = run(state, { type: "change_requisites", requisites: { accountNumber: "40702810000000000777", bik: "044525000" } }).state;
    const campaign = state.campaigns.c1!;
    expect(campaign.state).toBe("paused");
    expect(campaign.pauseReasons).toContain("requisites_changed");
    expect(new Set(state.notifications.map((n) => n.backerId))).toEqual(new Set(["b1", "b2"]));

    const payout = run(state, { type: "pay_stage", stageId: "st1", amount: 20_000, recipientAccountId: "40702810000000000777", authorConfirmed: true });
    expect(payout.error).not.toBeNull();
    expect(payout.state.payments).toHaveLength(0);
    expect(payout.state.policyDecisions.at(-1)?.allowed).toBe(false);
  });

  it("повторная команда с тем же commandId не меняет состояние (идемпотентность)", () => {
    const state = activeCampaign();
    const command = { type: "contribute", contributionId: "k1", backerId: "b1", amount: 1_500 } as const;
    const once = applyCampaignCommand(state, "c1", command, { commandId: "same", at: "t" }).state;
    const twice = applyCampaignCommand(once, "c1", command, { commandId: "same", at: "t" }).state;
    expect(twice).toBe(once);
    expect(twice.campaigns.c1?.contributions).toHaveLength(1);
  });

  it("сквозной путь: выплаты по этапам → fulfilled", () => {
    let state = fundedForPayouts();
    const pay = (stageId: string, amount: number) =>
      run(state, { type: "pay_stage", stageId, amount, recipientAccountId: SUPPLIER.requisites.accountNumber, authorConfirmed: true });
    state = pay("st1", 20_000).state;
    state = pay("st2", 10_000).state;
    expect(state.campaigns.c1?.state).toBe("fulfilled");
    expect(state.payments.map((p) => p.amount)).toEqual([20_000, 10_000]);
  });
});

describe("Ваучер и конверты (SPEC 2.4, 2.5)", () => {
  it("QR одноразовый, живёт 5 минут, старый QR не работает; погашение уменьшает конверт «Награды бэкерам»", () => {
    let state = activeCampaign();
    state = run(state, { type: "contribute", contributionId: "k1", backerId: "b1", amount: 1_500 }).state;
    const voucher = state.vouchers["k1:v1"]!;

    const ledgerBefore = buildCollectLedger([state.campaigns.c1!], Object.values(state.vouchers), { regime: "usn6" });
    expect([ledgerBefore.rewards.amount, ledgerBefore.tax.amount]).toEqual([600, 90]);

    const first = showVoucherQr(voucher, { backerId: "b1", now: "2026-08-10T10:00:00.000Z", nonce: "n1" });
    const second = first.ok ? showVoucherQr(first.value.voucher, { backerId: "b1", now: "2026-08-10T10:01:00.000Z", nonce: "n2" }) : first;
    if (!first.ok || !second.ok) throw new Error("QR не сгенерирован");

    expect(showVoucherQr(voucher, { backerId: "b2", now: "2026-08-10T10:00:00.000Z", nonce: "x" }).ok).toBe(false);
    expect(redeemVoucher(second.value.voucher, first.value.payload, { now: "2026-08-10T10:02:00.000Z", acquiringTxId: "tx" }).ok).toBe(false);
    expect(redeemVoucher(second.value.voucher, second.value.payload, { now: "2026-08-10T10:06:01.000Z", acquiringTxId: "tx" }).ok).toBe(false);

    const redeemed = redeemVoucher(second.value.voucher, second.value.payload, { now: "2026-08-10T10:03:00.000Z", acquiringTxId: "acq_1" });
    if (!redeemed.ok) throw new Error(redeemed.error);
    expect(redeemed.value).toMatchObject({ state: "redeemed", acquiringTxId: "acq_1", compensation: { amount: 300 } });
    expect(redeemVoucher(redeemed.value, second.value.payload, { now: "2026-08-10T10:03:30.000Z", acquiringTxId: "acq_2" }).ok).toBe(false);

    const ledgerAfter = buildCollectLedger([state.campaigns.c1!], [redeemed.value], { regime: "usn6" });
    expect(ledgerAfter.rewards.amount).toBe(0);
    expect(ledgerAfter.cashEvents).toEqual([expect.objectContaining({ amount: 300, kind: "forecast" })]);
  });
});

describe("Сид-сборы (SPEC 4.4)", () => {
  it("есть активный, завершённый и на паузе; все построены автоматом", async () => {
    const { COLLECT_SEED } = await import("@m/lib/demo/collect-seed");
    const states = Object.values(COLLECT_SEED.campaigns).map((c) => [c.id, c.state]);
    expect(states).toEqual([
      ["horeca-espresso", "goal_reached"],
      ["horeca-terrace", "active"],
      ["beauty-manicure", "fulfilled"],
      ["retail-hoodies", "paused"],
    ]);
  });
});

describe("Сбор → ядро Метронома (SPEC 2.5)", () => {
  it("взнос создаёт конверты «Награды бэкерам» и «Налог со сбора» и уменьшает Safe-to-Spend", async () => {
    const { syncTenantIntoCore } = await import("@/state/appStore");
    const { createInitialState } = await import("@m/lib/demo/fixtures");
    let collect = activeCampaign();
    collect = { ...collect, campaigns: { c1: { ...collect.campaigns.c1!, tenantId: "horeca" } } };
    collect = run(collect, { type: "contribute", contributionId: "k1", backerId: "b1", amount: 3_000 }).state;

    const before = createInitialState("horeca");
    const after = syncTenantIntoCore(before, collect, "horeca", { regime: "usn6" });
    const titles = after.envelopes.map((e) => e.title);
    expect(titles).toContain(REWARDS_ENVELOPE_TITLE);
    expect(titles).toContain(TAX_ENVELOPE_TITLE);
    // Награды бэкерам заменяют прежнее обязательство «backers»: 2 ваучера × 600 ₽ + налог 6% от 3 000 ₽.
    const oldBackers = before.obligations.find((o) => o.id === "backers")?.amount ?? 0;
    expect(after.committedTotal - before.committedTotal).toBe(1_200 - oldBackers + 180);
    expect(syncTenantIntoCore(after, collect, "horeca", { regime: "usn6" }).envelopes).toEqual(after.envelopes);
  });
});
