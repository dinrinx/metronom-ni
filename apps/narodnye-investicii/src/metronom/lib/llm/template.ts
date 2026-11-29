import type { ExplainPayload } from "@m/lib/llm/schemas";
import { formatMoney, formatRuDate } from "@m/lib/formatting";
import { STATUS_LABEL } from "@m/lib/llm/guards";

const SOURCES_BY_PROFILE: Record<ExplainPayload["industryProfileId"], string> = {
  horeca: "аренду, фонд оплаты труда, налоги и обязательства перед бэкерами",
  beauty: "записи, предоплаты, налоги и обязательства перед бэкерами",
  retail: "продажи, остатки, обязательства по поставкам и налоги",
};

// Шаблонный текст только из чисел ядра. Используется по умолчанию и при любой ошибке LLM (правило 7).
export function buildTemplateExplanation(payload: ExplainPayload): string {
  return (
    `Метроном учитывает ${SOURCES_BY_PROFILE[payload.industryProfileId]} и дату поставщика ${formatRuDate(payload.clarificationDate)}. ` +
    `Из ${formatMoney(payload.currentAccountsTotal)} на счетах ${formatMoney(payload.committedTotal)} уже связаны обязательствами, ` +
    `поэтому реально свободны ${formatMoney(payload.safeToSpend)}. Резерв пополняется только из новых свободных поступлений. ` +
    `Статус дня — «${STATUS_LABEL[payload.businessStatus]}».`
  );
}

function extractNumbers(text: string): number[] {
  const matches = text.match(/\d[\d\s  ]*\d|\d/g) ?? [];
  return matches.map((raw) => Number(raw.replace(/[\s  ]/g, "")));
}

// Все числа в ответе LLM должны совпадать с числами ядра (SPEC 4.3). Иначе — шаблон.
export function numbersMatchCore(text: string, payload: ExplainPayload): boolean {
  const [year, month, day] = payload.clarificationDate.split("-").map(Number);
  const allowed = new Set([
    payload.safeToSpend,
    payload.committedTotal,
    payload.currentAccountsTotal,
    year,
    month,
    day,
  ]);
  return extractNumbers(text).every((value) => allowed.has(value));
}
