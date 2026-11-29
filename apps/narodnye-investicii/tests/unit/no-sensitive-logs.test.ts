import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Логи (SPEC 4.3, 4.6 п. 2): в коде приложения нет console.* — промпты, документы, реквизиты и ключи не печатаются.
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("Логи без чувствительных данных", () => {
  const sources = files(join(__dirname, "../../src"));

  it("нет console.log/info/warn/error/debug в src", () => {
    const offenders = sources.filter((path) => /\bconsole\.(log|info|warn|error|debug|trace)\(/.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("ответ /api/llm не пробрасывает текст ошибки провайдера", () => {
    const adapter = readFileSync(join(__dirname, "../../src/metronom/lib/llm/adapter.ts"), "utf8");
    expect(adapter).not.toMatch(/error\.message/);
  });

  it("в коде и .env.example нет ключей облачных API", () => {
    const env = readFileSync(join(__dirname, "../../.env.example"), "utf8");
    const all = sources.map((path) => readFileSync(path, "utf8")).join("\n") + env;
    expect(all).not.toMatch(/sk-[A-Za-z0-9]{20,}|GIGACHAT_AUTH_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|api\.openai\.com|api\.giga\.chat/);
  });
});
