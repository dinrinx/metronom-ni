import { describe, expect, it } from "vitest";
import {
  backerVouchers,
  canAccessRoute,
  getBackerVoucher,
  getTenantCampaign,
  METRONOM_ROUTES,
  tenantCampaigns,
  toBackerCampaignView,
} from "@m/domain/access/access";
import { applyCampaignCommand, type CollectState } from "@m/domain/collect/campaign";
import { redeemVoucher, showVoucherQr } from "@m/domain/collect/voucher";
import { evaluatePolicy } from "@m/domain/policy/engine";
import { COLLECT_SEED } from "@m/lib/demo/collect-seed";

const AT = "2026-08-11T10:00:00.000Z";
let n = 0;
const meta = () => ({ commandId: `acc_${++n}`, at: AT });

function withMyContribution(): CollectState {
  return applyCampaignCommand(
    COLLECT_SEED,
    "horeca-terrace",
    { type: "contribute", contributionId: "me1", backerId: "backer_me", amount: 3_000 },
    meta(),
  ).state;
}

describe("Роли: бэкер не видит Метроном (SPEC 2.6, 2.8)", () => {
  it("бэкеру закрыты все экраны и API Метронома", () => {
    for (const route of METRONOM_ROUTES) expect(canAccessRoute("backer", route), route).toBe(false);
  });

  it("бэкеру открыты только витрина и свои награды", () => {
    expect(canAccessRoute("backer", "/backer")).toBe(true);
    expect(canAccessRoute("backer", "/backer/c/horeca-terrace")).toBe(true);
    expect(canAccessRoute("backer", "/backer/rewards")).toBe(true);
  });

  it("предприниматель видит Метроном и предпросмотр витрины, но не «Мои награды» бэкера", () => {
    expect(canAccessRoute("entrepreneur", "/safe-to-spend")).toBe(true);
    expect(canAccessRoute("entrepreneur", "/backer/c/horeca-terrace")).toBe(true);
    expect(canAccessRoute("entrepreneur", "/backer/rewards")).toBe(false);
  });

  it("витрина получает только проекцию: без реквизитов, ИНН, счёта автора, tenant и взносов других бэкеров", () => {
    const view = toBackerCampaignView(withMyContribution().campaigns["horeca-terrace"]!);
    const json = JSON.stringify(view);
    for (const forbidden of ["requisites", "accountNumber", "inn", "authorAccountId", "tenantId", "contributions", "backer_001", "backer_me", "4070281"]) {
      expect(json, forbidden).not.toContain(forbidden);
    }
    expect(view).toMatchObject({ supplierName: "ООО «Веранда-Строй» (синт.)", raised: 57_000, backersCount: 19 });
  });
});

describe("Изоляция данных: только свои записи, чужой id → отказ", () => {
  it("бэкер видит только свои ваучеры; чужой ваучер → FORBIDDEN", () => {
    const state = withMyContribution();
    const mine = backerVouchers(state, "backer_me");
    expect(mine.map((v) => v.id)).toEqual(["me1:v1"]);
    expect(getBackerVoucher(state, "backer_me", "me1:v1").ok).toBe(true);
    expect(getBackerVoucher(state, "backer_me", "horeca-terrace:k1:v1")).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(getBackerVoucher(state, "backer_me", "no-such")).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("предприниматель видит только сборы своего бизнеса; чужой сбор → FORBIDDEN", () => {
    expect(tenantCampaigns(COLLECT_SEED, "beauty").map((c) => c.id)).toEqual(["beauty-manicure"]);
    expect(getTenantCampaign(COLLECT_SEED, "beauty", "beauty-manicure").ok).toBe(true);
    expect(getTenantCampaign(COLLECT_SEED, "beauty", "horeca-espresso")).toEqual({ ok: false, error: "FORBIDDEN" });
  });

  it("вернуть чужой ваучер нельзя", () => {
    const state = withMyContribution();
    const result = applyCampaignCommand(state, "horeca-terrace", { type: "refund_voucher", voucherId: "horeca-terrace:k1:v1", backerId: "backer_me" }, meta());
    expect(result.error).toMatch(/именной/);
    expect(result.state.vouchers["horeca-terrace:k1:v1"]?.state).toBe("issued");
  });
});

describe("QR (SPEC 2.4): повтор и просрочка → отказ", () => {
  const voucher = () => withMyContribution().vouchers["me1:v1"]!;

  it("повторное погашение того же QR → отказ", () => {
    const shown = showVoucherQr(voucher(), { backerId: "backer_me", now: AT, nonce: "n1" });
    if (!shown.ok) throw new Error(shown.error);
    const first = redeemVoucher(shown.value.voucher, shown.value.payload, { now: AT, acquiringTxId: "acq_1" });
    if (!first.ok) throw new Error(first.error);
    expect(redeemVoucher(first.value, shown.value.payload, { now: AT, acquiringTxId: "acq_2" })).toMatchObject({ ok: false });
  });

  it("просроченный QR (через 5 минут) → отказ", () => {
    const shown = showVoucherQr(voucher(), { backerId: "backer_me", now: AT, nonce: "n2" });
    if (!shown.ok) throw new Error(shown.error);
    const late = redeemVoucher(shown.value.voucher, shown.value.payload, { now: "2026-08-11T10:05:01.000Z", acquiringTxId: "acq_3" });
    expect(late).toEqual({ ok: false, error: "Срок QR (5 минут) истёк." });
  });

  it("скриншот старого QR после нового показа → отказ", () => {
    const first = showVoucherQr(voucher(), { backerId: "backer_me", now: AT, nonce: "old" });
    if (!first.ok) throw new Error(first.error);
    const second = showVoucherQr(first.value.voucher, { backerId: "backer_me", now: AT, nonce: "new" });
    if (!second.ok) throw new Error(second.error);
    expect(redeemVoucher(second.value.voucher, first.value.payload, { now: AT, acquiringTxId: "acq_4" })).toMatchObject({ ok: false });
  });

  it("чужой бэкер не может показать QR по моему ваучеру", () => {
    expect(showVoucherQr(voucher(), { backerId: "backer_001", now: AT, nonce: "x" })).toMatchObject({ ok: false });
  });
});

describe("Деньги сбора: Policy Engine (SPEC 1 п. 4, 4.2)", () => {
  const paying = () => applyCampaignCommand(COLLECT_SEED, "horeca-espresso", { type: "start_payouts" }, meta()).state;

  it("выплата на счёт автора → отказ, правило 4 в ответе", () => {
    const state = paying();
    const campaign = state.campaigns["horeca-espresso"]!;
    const result = applyCampaignCommand(
      state,
      campaign.id,
      { type: "pay_stage", stageId: campaign.stages[0]!.id, amount: 160_000, recipientAccountId: campaign.authorAccountId, authorConfirmed: true },
      meta(),
    );
    expect(result.error).toMatch(/правило 4/);
    expect(result.state.policyDecisions.at(-1)).toMatchObject({ allowed: false, rule: 4 });
    expect(result.state.payments).toHaveLength(COLLECT_SEED.payments.length);
    expect(evaluatePolicy({ kind: "author_withdrawal", campaign, amount: 1, recipientAccountId: campaign.authorAccountId }, { id: "p", at: AT })).toMatchObject({ allowed: false, rule: 4 });
  });

  it("выплата при paused → отказ, правило 6 в ответе (даже на верные реквизиты поставщика)", () => {
    let state = paying();
    state = applyCampaignCommand(state, "horeca-espresso", { type: "moderator_flag" }, meta()).state;
    const campaign = state.campaigns["horeca-espresso"]!;
    expect(campaign.state).toBe("paused");
    const result = applyCampaignCommand(
      state,
      campaign.id,
      { type: "pay_stage", stageId: campaign.stages[0]!.id, amount: 160_000, recipientAccountId: campaign.supplier.requisites.accountNumber, authorConfirmed: true },
      meta(),
    );
    expect(result.error).toMatch(/правило 6/);
    expect(result.state.policyDecisions.at(-1)).toMatchObject({ allowed: false, rule: 6 });
  });
});
