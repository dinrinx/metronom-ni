import { describe, expect, it } from "vitest";
import { checkPurchase } from "@m/domain/planning/purchase-check";
import { buildPlanForecast } from "@m/domain/planning/plan-mode";
import { buildPromiseHistory, campaignLevel } from "@m/domain/collect/promises";
import { applyCampaignCommand } from "@m/domain/collect/campaign";
import { COLLECT_SEED } from "@m/lib/demo/collect-seed";
import { createInitialState } from "@m/lib/demo/fixtures";
import { buildBizSnapshot, TODAY } from "@/lib/bizSnapshot";

describe("Проверка крупной траты (SPEC 2.2)", () => {
  const snapshot = buildBizSnapshot(createInitialState("horeca"), COLLECT_SEED, "horeca", { regime: "usn6" });

  it("покупка ниже резерва → 4 варианта, кредит последним, предзаказ среди них", () => {
    const check = checkPurchase({ amount: 280_000, supplierName: "ООО «Кофе-Техника»", plan: snapshot.plan, reserveFloor: snapshot.reserveFloor, today: TODAY });
    expect(check.fits).toBe(false);
    expect(check.shortfall).toBeGreaterThan(0);
    expect(check.options.map((o) => o.id)).toHaveLength(4);
    expect(check.options.at(-1)?.id).toBe("credit");
    expect(check.options.at(-1)?.toRepay).toBeGreaterThan(280_000);
    expect(check.options.map((o) => o.id)).toContain("preorder");
    expect(check.options[0]?.id).toBe("delay");
  });

  it("покупка в пределах резерва — вариантов не нужно", () => {
    const check = checkPurchase({ amount: 1_000, supplierName: "x", plan: snapshot.plan, reserveFloor: 0, today: TODAY });
    expect(check.fits).toBe(true);
  });
});

describe("Режим «План» (SPEC 2.1)", () => {
  it("находит, сколько не хватает до резерва и к какой дате", () => {
    const forecast = buildPlanForecast({ rent: 60_000, taxRegime: "usn6", plannedRevenue: 250_000, oneOffPurchases: 180_000, desiredReserve: 50_000 }, TODAY);
    expect(forecast.shortfall).toBe(50_000 - forecast.plan.minimumBalance);
    expect(forecast.shortfallDate).toBe(TODAY);
  });
});

describe("История обещаний и лимит (SPEC 2.6, 2.7)", () => {
  it("Beauty: завершённый сбор, награды в срок, отзывы только от получивших → «Проверенный»", () => {
    const campaigns = Object.values(COLLECT_SEED.campaigns).filter((c) => c.tenantId === "beauty");
    const history = buildPromiseHistory(campaigns, Object.values(COLLECT_SEED.vouchers), COLLECT_SEED.reviews);
    expect(history).toMatchObject({ completedCampaigns: 1, vouchersTotal: 30, vouchersRedeemedOnTime: 27 });
    expect(history.reviews).toHaveLength(3);
    expect(campaignLevel(history)).toMatchObject({ id: "proven", limit: 600_000 });
  });

  it("без завершённых сборов — «Новичок», лимит 300 000 ₽", () => {
    const campaigns = Object.values(COLLECT_SEED.campaigns).filter((c) => c.tenantId === "horeca");
    expect(campaignLevel(buildPromiseHistory(campaigns, [], []))).toMatchObject({ id: "novice", limit: 300_000 });
  });
});

describe("Возврат ваучера по запросу (SPEC 2.4)", () => {
  it("бэкер возвращает деньги до погашения, пока сбор идёт; чужой ваучер вернуть нельзя", () => {
    const voucherId = "horeca-terrace:k1:v1";
    const foreign = applyCampaignCommand(COLLECT_SEED, "horeca-terrace", { type: "refund_voucher", voucherId, backerId: "someone" }, { commandId: "r0", at: "2026-08-12T10:00:00.000Z" });
    expect(foreign.error).not.toBeNull();

    const result = applyCampaignCommand(COLLECT_SEED, "horeca-terrace", { type: "refund_voucher", voucherId, backerId: "backer_001" }, { commandId: "r1", at: "2026-08-12T10:00:00.000Z" });
    expect(result.error).toBeNull();
    expect(result.state.vouchers[voucherId]?.state).toBe("refunded");
    expect(result.state.campaigns["horeca-terrace"]?.contributions[0]).toMatchObject({ amount: 0, refunded: true });
  });
});
