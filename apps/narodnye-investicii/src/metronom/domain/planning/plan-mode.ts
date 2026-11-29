// Режим «План» (SPEC 2.1, 2.8): бизнес ещё без оборота. Пять полей → прогноз на 30 дней и дата нехватки денег.
import type { CashEvent, Money, Obligation } from "@m/domain/types";
import { build30DayPlan, type ThirtyDayPlan } from "@m/domain/finance/build-30-day-plan";

export type PlanInputs = {
  rent: Money; // аренда в месяц
  taxRegime: "usn6" | "npd";
  plannedRevenue: Money; // плановая выручка в месяц
  oneOffPurchases: Money; // разовые покупки до запуска
  desiredReserve: Money; // желаемый резерв
};

export type PlanForecast = {
  plan: ThirtyDayPlan;
  /** Сколько не хватает, чтобы баланс ни разу не опустился ниже резерва. */
  shortfall: Money;
  /** Первая дата, когда баланс опускается ниже резерва. */
  shortfallDate: string | null;
};

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const source = { id: "src_plan", type: "user_confirmation" as const, title: "План запуска", capturedAt: "2026-08-11T09:41:00.000Z" };

export function buildPlanForecast(inputs: PlanInputs, startDate: string): PlanForecast {
  const taxRate = inputs.taxRegime === "usn6" ? 0.06 : 0.04;
  const dailyRevenue = Math.round(inputs.plannedRevenue / 30);
  // Выручка начинается после запуска (через неделю), растёт ровно.
  const cashEvents: CashEvent[] = Array.from({ length: 23 }, (_, index) => ({
    id: `plan_rev_${index}`,
    date: addDays(startDate, 7 + index),
    amount: dailyRevenue,
    kind: "forecast" as const,
    label: "Плановая выручка",
    source,
  }));
  const obligation = (id: string, title: string, amount: Money, offset: number, category: Obligation["category"]): Obligation => ({
    id,
    category,
    title,
    amount,
    dueDate: addDays(startDate, offset),
    status: "confirmed",
    priority: "critical",
    sourceSummary: "План запуска",
    sources: [source],
  });
  const obligations = [
    obligation("plan_purchases", "Разовые покупки", inputs.oneOffPurchases, 0, "supplier"),
    obligation("plan_rent", "Аренда", inputs.rent, 1, "rent"),
    obligation("plan_tax", "Налог", Math.round(dailyRevenue * 23 * taxRate), 28, "tax"),
  ];

  const plan = build30DayPlan({ startDate, openingBalance: 0, cashEvents, obligations });
  const shortfall = Math.max(0, inputs.desiredReserve - plan.minimumBalance);
  const firstBelow = plan.days.find((day) => day.closingBalance < inputs.desiredReserve);
  return { plan, shortfall, shortfallDate: firstBelow?.date ?? null };
}
