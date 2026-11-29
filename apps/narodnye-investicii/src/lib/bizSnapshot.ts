// Снимок данных для вкладок предпринимателя: ядро Метронома + конверты сборов бизнеса. Только чтение, без записи в стор.
import type { DemoState, IndustryProfileId } from "@m/domain/types";
import { build30DayPlan } from "@m/domain/finance/build-30-day-plan";
import { recalculateState } from "@m/domain/events/reducer";
import { applyCollectLedger, type TaxSettings } from "@m/domain/collect/envelopes";
import type { CollectState } from "@m/domain/collect/campaign";
import { createInitialState, DEMO_NOW } from "@m/lib/demo/fixtures";
import { tenantLedger } from "@/state/appStore";

export const TODAY = DEMO_NOW.slice(0, 10);

export const STATUS_VIEW: Record<DemoState["businessStatus"], { label: string; color: string; soft: string }> = {
  ok: { label: "Всё под контролем", color: "var(--color-success)", soft: "var(--color-success-soft)" },
  risk: { label: "Есть риск", color: "var(--color-warning)", soft: "var(--color-warning-soft)" },
  needs_clarification: { label: "Нужно уточнение", color: "var(--color-info)", soft: "var(--color-surface)" },
};

export function buildBizSnapshot(core: DemoState, collect: CollectState, tenantId: IndustryProfileId, tax: TaxSettings) {
  const base = core.industryProfileId === tenantId ? core : createInitialState(tenantId);
  const ledger = tenantLedger(collect, tenantId, tax);
  const withCollect = ledger.tax.base > 0 ? applyCollectLedger(base, ledger) : base;
  const state = recalculateState(withCollect, "Снимок для вкладок");
  const plan = build30DayPlan({
    startDate: TODAY,
    openingBalance: state.currentAccountsTotal,
    cashEvents: state.cashEvents,
    obligations: state.obligations,
  });
  const nextRisk =
    state.obligations
      .filter((item) => item.dueDate !== null && item.dueDate >= TODAY)
      .sort((a, b) => (a.dueDate! < b.dueDate! ? -1 : 1))[0] ?? null;
  return { state, plan, ledger, nextRisk, reserveFloor: state.reserveRule.minimumSafeToSpend };
}
