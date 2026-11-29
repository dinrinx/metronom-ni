import type { ExplainPayload, ExplanationSource } from "@m/lib/llm/schemas";
import { buildTemplateExplanation, numbersMatchCore } from "@m/lib/llm/template";

const REQUEST_TIMEOUT_MS = 8_000;

export type LlmConfig = { baseUrl: string; model: string };

// Модель меняется только конфигом (SPEC 4.6 п. 1): локальный OpenAI-совместимый сервер (Ollama, vLLM).
export function readLlmConfig(env: Record<string, string | undefined> = process.env): LlmConfig | null {
  const baseUrl = env.LLM_BASE_URL?.trim();
  const model = env.LLM_MODEL?.trim();
  if (!baseUrl || !model) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ""), model };
}

async function chatCompletion(config: LlmConfig, prompt: string): Promise<string> {
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      model: config.model,
      temperature: 0.1,
      max_tokens: 220,
      messages: [
        {
          role: "system",
          content:
            "Ты объясняешь уже рассчитанное финансовое решение. Используй только числа из запроса, не придумывай новые. Ответь 2–3 предложениями без вступления.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!response.ok) throw new Error(`LLM_HTTP_${response.status}`);
  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("LLM_EMPTY_COMPLETION");
  return content.trim();
}

export async function explainDecision(
  payload: ExplainPayload,
  options: { mode?: "mock" | "live" | "auto"; config?: LlmConfig | null } = {},
): Promise<{ explanation: string; source: ExplanationSource; errorCode: string | null }> {
  const template = buildTemplateExplanation(payload);
  const config = options.config === undefined ? readLlmConfig() : options.config;
  if (options.mode === "mock" || config === null) {
    return { explanation: template, source: "template", errorCode: null };
  }

  const prompt =
    `На счетах ${payload.currentAccountsTotal} рублей, связано обязательствами ${payload.committedTotal}, ` +
    `реально свободно ${payload.safeToSpend}. Дата поставщика подтверждена пользователем: ${payload.clarificationDate}. ` +
    "Коротко объясни, почему логический резерв безопаснее физического перевода на этом шаге.";

  try {
    const text = await chatCompletion(config, prompt);
    if (text.length < 20 || !numbersMatchCore(text, payload)) {
      return { explanation: template, source: "template", errorCode: "LLM_CHECK_FAILED" };
    }
    return { explanation: text, source: "llm", errorCode: null };
  } catch (error) {
    return {
      explanation: template,
      source: "template",
      errorCode: error instanceof Error ? error.message : "LLM_UNAVAILABLE",
    };
  }
}
