import { NextResponse } from "next/server";
import { explainDecision } from "@m/lib/llm/adapter";
import { explainRequestSchema } from "@m/lib/llm/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const parsed = explainRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_REQUEST", message: "Запрос к LLM-слою не прошёл валидацию." } },
      { status: 400 },
    );
  }

  const result = await explainDecision(parsed.data.payload, { mode: parsed.data.mode });
  return NextResponse.json({ ok: true, ...result });
}
