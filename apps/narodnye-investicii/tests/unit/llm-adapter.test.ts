import { afterEach, describe, expect, it, vi } from "vitest";
import { explainDecision, readLlmConfig } from "@m/lib/llm/adapter";
import { buildTemplateExplanation, numbersMatchCore } from "@m/lib/llm/template";

const payload = {
  industryProfileId: "horeca" as const,
  safeToSpend: 86_000,
  committedTotal: 334_000,
  currentAccountsTotal: 420_000,
  clarificationDate: "2026-08-18",
};

function mockCompletion(content: string) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("LLM adapter", () => {
  it("без LLM_BASE_URL/LLM_MODEL — шаблон, сеть не трогается", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(readLlmConfig({})).toBeNull();
    const result = await explainDecision(payload, { config: null });
    expect(result.source).toBe("template");
    expect(result.explanation).toBe(buildTemplateExplanation(payload));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("шаблон содержит только числа ядра", () => {
    const text = buildTemplateExplanation(payload);
    expect(numbersMatchCore(text, payload)).toBe(true);
  });

  it("ответ модели с числами ядра принимается", async () => {
    vi.stubGlobal("fetch", mockCompletion("Свободно 86 000 ₽ из 420 000 ₽, остальное связано до 18 августа."));
    const result = await explainDecision(payload, { config: { baseUrl: "http://llm.local/v1", model: "m" } });
    expect(result.source).toBe("llm");
  });

  it("выдуманное число → шаблон", async () => {
    vi.stubGlobal("fetch", mockCompletion("Можно смело потратить 150 000 ₽ уже сегодня."));
    const result = await explainDecision(payload, { config: { baseUrl: "http://llm.local/v1", model: "m" } });
    expect(result).toMatchObject({ source: "template", errorCode: "LLM_CHECK_FAILED" });
  });

  it("модель недоступна → шаблон", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    const result = await explainDecision(payload, { config: { baseUrl: "http://llm.local/v1", model: "m" } });
    expect(result.source).toBe("template");
  });
});
