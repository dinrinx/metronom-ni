import type { ExplainPayload, ExplanationSource } from "@m/lib/llm/schemas";
import { buildTemplateExplanation, numbersMatchCore } from "@m/lib/llm/template";
import { containsActionCommand, detectPii, statusMatchesCore, STATUS_LABEL, type GuardFailure } from "@m/lib/llm/guards";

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

export function buildPrompt(payload: ExplainPayload): string {
  return (
    `На счетах ${payload.currentAccountsTotal} рублей, связано обязательствами ${payload.committedTotal}, ` +
    `реально свободно ${payload.safeToSpend}. Дата поставщика подтверждена пользователем: ${payload.clarificationDate}. ` +
    `Статус дня: «${STATUS_LABEL[payload.businessStatus]}». ` +
    "Коротко объясни, почему логический резерв безопаснее физического перевода на этом шаге."
  );
}

/** Проверка ответа модели (SPEC 4.3): числа = ядро, статус = ядро, нет ПДн и нет команд двигать деньги. */
export function checkModelOutput(text: string, payload: ExplainPayload): GuardFailure | null {
  if (text.length < 20) return "TOO_SHORT";
  if (detectPii(text).length > 0) return "PII_IN_OUTPUT";
  if (containsActionCommand(text)) return "ACTION_COMMAND";
  if (!statusMatchesCore(text, payload.businessStatus)) return "STATUS_MISMATCH";
  if (!numbersMatchCore(text, payload)) return "NUMBERS_MISMATCH";
  return null;
}

type Result = { explanation: string; source: ExplanationSource; errorCode: string | null };

/** Вызов модели под защитой: ПДн в промпте → вызов блокируется; любой сбой проверки → шаблон ядра. */
export async function callModelGuarded(config: LlmConfig, prompt: string, payload: ExplainPayload): Promise<Result> {
  const template = buildTemplateExplanation(payload);
  if (detectPii(prompt).length > 0) {
    return { explanation: template, source: "template", errorCode: "PII_IN_PROMPT" };
  }
  try {
    const text = await chatCompletion(config, prompt);
    const failure = checkModelOutput(text, payload);
    if (failure) return { explanation: template, source: "template", errorCode: failure };
    return { explanation: text, source: "llm", errorCode: null };
  } catch {
    // Текст ошибки провайдера наружу не отдаём: в нём может быть адрес модели или фрагменты запроса.
    return { explanation: template, source: "template", errorCode: "LLM_UNAVAILABLE" };
  }
}

export async function explainDecision(
  payload: ExplainPayload,
  options: { mode?: "mock" | "live" | "auto"; config?: LlmConfig | null } = {},
): Promise<Result> {
  const config = options.config === undefined ? readLlmConfig() : options.config;
  if (options.mode === "mock" || config === null) {
    return { explanation: buildTemplateExplanation(payload), source: "template", errorCode: null };
  }
  return callModelGuarded(config, buildPrompt(payload), payload);
}
