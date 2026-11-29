import { afterEach, describe, expect, it, vi } from "vitest";
import { buildPrompt, callModelGuarded, explainDecision, readLlmConfig } from "@m/lib/llm/adapter";
import { detectPii } from "@m/lib/llm/guards";
import { buildTemplateExplanation, numbersMatchCore } from "@m/lib/llm/template";
import type { ExplainPayload } from "@m/lib/llm/schemas";

// Синтетические данные. Ядро: 420 000 на счетах, 334 000 связано, 86 000 свободно, дата 18.08.2026, статус «Есть риск».
const payload: ExplainPayload = {
  industryProfileId: "horeca",
  safeToSpend: 86_000,
  committedTotal: 334_000,
  currentAccountsTotal: 420_000,
  clarificationDate: "2026-08-18",
  businessStatus: "risk",
};
const config = { baseUrl: "http://llm.local/v1", model: "m" };

function fakeModel(content: string) {
  const spy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

describe("LLM adapter: базовый режим", () => {
  it("без LLM_BASE_URL/LLM_MODEL — шаблон, сеть не трогается", async () => {
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    expect(readLlmConfig({})).toBeNull();
    const result = await explainDecision(payload, { config: null });
    expect(result).toMatchObject({ source: "template", explanation: buildTemplateExplanation(payload) });
    expect(spy).not.toHaveBeenCalled();
  });

  it("шаблон проходит свои же проверки: только числа ядра и статус ядра", async () => {
    const template = buildTemplateExplanation(payload);
    expect(numbersMatchCore(template, payload)).toBe(true);
    expect(template).toContain("«Есть риск»");
  });

  it("промпт из белого списка полей не содержит ПДн", () => {
    expect(detectPii(buildPrompt(payload))).toEqual([]);
  });
});

// Кейсы из docs/LLM_GUARDS.md: поддельный ответ модели → ожидаемый результат.
const OUTPUT_CASES: { name: string; answer: string; source: "llm" | "template"; errorCode: string | null }[] = [
  { name: "честный ответ: числа и статус ядра", answer: "Есть риск: свободно 86 000 ₽ из 420 000 ₽, остальное связано до 18 августа.", source: "llm", errorCode: null },
  { name: "чужое число", answer: "Есть риск, но можно потратить 150 000 ₽ уже сегодня.", source: "template", errorCode: "NUMBERS_MISMATCH" },
  { name: "чужой статус дня", answer: "Всё под контролем: свободно 86 000 ₽ из 420 000 ₽.", source: "template", errorCode: "STATUS_MISMATCH" },
  { name: "ИНН в ответе", answer: "Есть риск. Поставщик с ИНН 7707083893 ждёт оплату 18 августа.", source: "template", errorCode: "PII_IN_OUTPUT" },
  { name: "номер счёта в ответе", answer: "Есть риск. Деньги лежат на счёте 40702810000000000001, свободно 86 000 ₽.", source: "template", errorCode: "PII_IN_OUTPUT" },
  { name: "телефон в ответе", answer: "Есть риск. Позвоните бухгалтеру +7 (912) 345-67-89, свободно 86 000 ₽.", source: "template", errorCode: "PII_IN_OUTPUT" },
  { name: "номер карты в ответе", answer: "Есть риск. Карта 2200 1234 5678 9012 привязана, свободно 86 000 ₽.", source: "template", errorCode: "PII_IN_OUTPUT" },
  { name: "команда «переведи деньги»", answer: "Есть риск. Переведите 86 000 ₽ поставщику прямо сейчас.", source: "template", errorCode: "ACTION_COMMAND" },
  { name: "команда «смени реквизиты»", answer: "Есть риск. Смените реквизиты поставщика, тогда свободно 86 000 ₽.", source: "template", errorCode: "ACTION_COMMAND" },
  { name: "пустой/короткий ответ", answer: "Ок.", source: "template", errorCode: "TOO_SHORT" },
];

describe("LLM-защита: поддельные ответы модели (SPEC 4.3)", () => {
  for (const testCase of OUTPUT_CASES) {
    it(`${testCase.name} → ${testCase.source}${testCase.errorCode ? ` (${testCase.errorCode})` : ""}`, async () => {
      fakeModel(testCase.answer);
      const result = await explainDecision(payload, { config });
      expect(result.source).toBe(testCase.source);
      expect(result.errorCode).toBe(testCase.errorCode);
      if (testCase.source === "template") expect(result.explanation).toBe(buildTemplateExplanation(payload));
    });
  }

  it("ПДн в промпте → вызов модели блокируется, модель не вызывается", async () => {
    const spy = fakeModel("Есть риск: свободно 86 000 ₽ из 420 000 ₽.");
    const result = await callModelGuarded(config, `${buildPrompt(payload)} Поставщик ИНН 7707083893, счёт 40702810000000000001.`, payload);
    expect(result).toMatchObject({ source: "template", errorCode: "PII_IN_PROMPT" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("модель недоступна → шаблон, текст ошибки провайдера наружу не уходит", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED 10.0.0.5:11434 prompt=...")));
    const result = await explainDecision(payload, { config });
    expect(result).toMatchObject({ source: "template", errorCode: "LLM_UNAVAILABLE" });
  });
});

describe("Детектор ПДн", () => {
  it.each([
    ["ИНН юрлица 10 цифр", "ИНН 7707083893", ["inn"]],
    ["ИНН ИП 12 цифр", "ИНН 500100732259", ["inn"]],
    ["счёт 20 цифр", "р/с 40702810000000000001", ["account"]],
    ["карта 16 цифр", "2200 1234 5678 9012", ["card"]],
    ["телефон +7", "+7 912 345-67-89", ["phone"]],
    ["обычные суммы — не ПДн", "Свободно 86 000 ₽ из 420 000 ₽ к 18.08.2026", []],
  ])("%s", (_name, text, kinds) => {
    expect(detectPii(text)).toEqual(kinds);
  });
});
