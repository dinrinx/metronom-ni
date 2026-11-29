// Защита LLM-слоя (SPEC 1 п. 2, 3, 7; 4.3). Чистые функции: детектор ПДн, сверка статуса дня, запрет команд.
import type { BusinessStatus } from "@m/domain/types";

export type PiiKind = "inn" | "account" | "card" | "phone";

// Порядок важен: длинные последовательности цифр проверяем раньше коротких.
const PII_PATTERNS: { kind: PiiKind; pattern: RegExp }[] = [
  { kind: "phone", pattern: /(?:\+7|(?<!\d)8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?!\d)/ },
  { kind: "account", pattern: /(?<!\d)\d{20}(?!\d)/ },
  { kind: "card", pattern: /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/ },
  { kind: "inn", pattern: /(?<!\d)(?:\d{12}|\d{10})(?!\d)/ },
];

/** Минимальный детектор ПДн: ИНН (10/12 цифр), счёт (20), карта (16), телефон (+7 / 8). */
export function detectPii(text: string): PiiKind[] {
  return PII_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ kind }) => kind);
}

export const STATUS_LABEL: Record<BusinessStatus, string> = {
  ok: "Всё под контролем",
  risk: "Есть риск",
  needs_clarification: "Нужно уточнение",
};

// Фразы, которыми модель может «объявить» статус дня.
const STATUS_PHRASES: Record<BusinessStatus, RegExp> = {
  ok: /вс[её] под контролем|вс[её] в порядке|рисков нет|без рисков/i,
  risk: /есть риск|кассов\w* разрыв|риск разрыва|не хватит денег/i,
  needs_clarification: /нужно уточнени|требует уточнени|нужно уточнить/i,
};

/** Статус в тексте = статус ядра: текст не должен объявлять другой статус дня. */
export function statusMatchesCore(text: string, status: BusinessStatus): boolean {
  return (Object.keys(STATUS_PHRASES) as BusinessStatus[])
    .filter((other) => other !== status)
    .every((other) => !STATUS_PHRASES[other].test(text));
}

// У LLM нет платёжных функций (SPEC 1 п. 3): текст с призывом двигать деньги или менять реквизиты не показываем.
const ACTION_PATTERN =
  /перевед[иёе]|перевести деньги|переведите|отправ(ь|ьте|ить) (деньги|платёж|платеж)|оплати(те)?\b|смени(те)?\s+реквизит|смена реквизит|измени(те)?\s+реквизит|новые реквизиты|оформи(те)?\s+кредит|подпиши(те)?/i;

export function containsActionCommand(text: string): boolean {
  return ACTION_PATTERN.test(text);
}

export type GuardFailure = "PII_IN_PROMPT" | "PII_IN_OUTPUT" | "NUMBERS_MISMATCH" | "STATUS_MISMATCH" | "ACTION_COMMAND" | "TOO_SHORT";
