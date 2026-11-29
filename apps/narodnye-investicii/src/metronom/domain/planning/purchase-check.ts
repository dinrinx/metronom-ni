// «Проверка крупной траты» (SPEC 2.2): единственная точка входа в сбор.
// Детерминированный расчёт ядра; LLM здесь не участвует.
import type { Money } from "@m/domain/types";
import type { ThirtyDayPlan } from "@m/domain/finance/build-30-day-plan";

export type FundingOptionId = "delay" | "installment" | "preorder" | "credit";

export type FundingOption = {
  id: FundingOptionId;
  title: string;
  summary: string;
  /** Оси ранжирования Planning Engine: меньше — лучше. */
  risk: number;
  cost: Money;
  debtLoad: Money;
  impact: number;
  /** Дата, когда хватит денег (для «Отложить»). */
  availableDate?: string;
  /** Сумма к возврату (для рассрочки и кредита). */
  toRepay?: Money;
};

export type PurchaseCheck = {
  amount: Money;
  supplierName: string;
  reserveFloor: Money;
  minBalanceBefore: Money;
  minBalanceAfter: Money;
  shortfall: Money;
  fits: boolean;
  options: FundingOption[];
  orderExplanation: string;
};

export const INSTALLMENT_MARKUP = 0.05;
export const CREDIT_RATE_YEAR = 0.24;
export const CREDIT_MONTHS = 3;
export const PREORDER_REWARD_COST_SHARE = 0.35;
export const PREORDER_TAX_RATE = 0.06;

const rub = (value: Money) => `${new Intl.NumberFormat("ru-RU").format(value)} ₽`;

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Ранжирование по Risk → Cost → Debt Load → Impact; кредит — всегда последний вариант (2.2 п. 4). */
export function rankOptions(options: FundingOption[]): FundingOption[] {
  return [...options].sort((a, b) => {
    if ((a.id === "credit") !== (b.id === "credit")) return a.id === "credit" ? 1 : -1;
    return a.risk - b.risk || a.cost - b.cost || a.debtLoad - b.debtLoad || a.impact - b.impact;
  });
}

export function checkPurchase(input: {
  amount: Money;
  supplierName: string;
  plan: ThirtyDayPlan;
  reserveFloor: Money;
  today: string;
}): PurchaseCheck {
  const { amount, plan, reserveFloor } = input;
  const minBalanceAfter = plan.minimumBalance - amount;
  const shortfall = Math.max(0, reserveFloor - minBalanceAfter);
  const fits = shortfall === 0;

  const days = plan.days;
  const netPerDay = days.length > 0 ? (days.reduce((sum, day) => sum + day.inflows - day.outflows, 0)) / days.length : 0;
  // Дату «когда хватит» называем, только если поток денег положительный; иначе честно говорим, что её нет.
  const waitDays = netPerDay > 0 ? Math.ceil(shortfall / netPerDay) : null;
  const creditInterest = Math.round(amount * CREDIT_RATE_YEAR * (CREDIT_MONTHS / 12));
  const preorderCost = Math.round(amount * (PREORDER_REWARD_COST_SHARE + PREORDER_TAX_RATE));

  const options: FundingOption[] = [
    {
      id: "delay",
      title: "Отложить в конверт и купить позже",
      summary:
        waitDays === null
          ? "Откладывать свободные поступления в конверт. При текущем потоке денег за 30 дней сумма не накопится — сначала сократите расходы."
          : "Откладывать свободные поступления в конверт и купить, когда денег хватит без ущерба резерву.",
      risk: 1,
      cost: 0,
      debtLoad: 0,
      impact: 3,
      ...(waitDays === null ? {} : { availableDate: addDays(input.today, waitDays) }),
    },
    {
      id: "installment",
      title: "Рассрочка или лизинг у поставщика",
      summary: `Заглушка: 3 платежа, наценка ${INSTALLMENT_MARKUP * 100}% — к оплате ${rub(Math.round(amount * (1 + INSTALLMENT_MARKUP)))}.`,
      risk: 2,
      cost: Math.round(amount * INSTALLMENT_MARKUP),
      debtLoad: amount,
      impact: 1,
      toRepay: Math.round(amount * (1 + INSTALLMENT_MARKUP)),
    },
    {
      id: "preorder",
      title: "Предзаказ у своих клиентов",
      summary: `Клиенты оплачивают товар заранее, деньги идут поставщику. Себестоимость наград и налог — около ${rub(preorderCost)} из своих денег позже.`,
      risk: 2,
      cost: preorderCost,
      debtLoad: 0,
      impact: 2,
    },
    {
      id: "credit",
      title: "Овердрафт или кредит ВТБ",
      summary: `Только как последний вариант: ${CREDIT_MONTHS} мес., к возврату ${rub(amount + creditInterest)}.`,
      risk: 3,
      cost: creditInterest,
      debtLoad: amount,
      impact: 1,
      toRepay: amount + creditInterest,
    },
  ];

  const ranked = rankOptions(options);
  return {
    amount,
    supplierName: input.supplierName,
    reserveFloor,
    minBalanceBefore: plan.minimumBalance,
    minBalanceAfter,
    shortfall,
    fits,
    options: ranked,
    orderExplanation:
      "Порядок: сначала меньший риск, затем меньшая стоимость, затем меньшая долговая нагрузка и влияние на бизнес. " +
      "Кредит всегда последним: он закрывает разрыв быстрее всех, но добавляет платный долг.",
  };
}
