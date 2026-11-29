import { z } from "zod";

// Белый список полей, которые ядро отдаёт LLM-слою (SPEC 4.3): только числа и дата, без реквизитов и ПДн.
export const explainRequestSchema = z.object({
  mode: z.enum(["mock", "live", "auto"]).default("auto"),
  kind: z.enum(["explainDecision"]),
  payload: z.object({
    industryProfileId: z.enum(["horeca", "beauty", "retail"]),
    safeToSpend: z.number().int().nonnegative(),
    committedTotal: z.number().int().nonnegative(),
    currentAccountsTotal: z.number().int().nonnegative(),
    clarificationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    // Статус дня из ядра: ответ модели обязан ему соответствовать.
    businessStatus: z.enum(["ok", "risk", "needs_clarification"]).default("ok"),
  }),
});

export type ExplainRequest = z.infer<typeof explainRequestSchema>;
export type ExplainPayload = ExplainRequest["payload"];
export type ExplanationSource = "template" | "llm";
