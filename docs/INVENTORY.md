# INVENTORY — этап 1 (29.11.2026)

Пути ниже — от `apps/narodnye-investicii/` (далее `A/`). Корневой `INVENTORY.md` — устаревший отчёт этапа 0 (пути `apps/metronom/*` уже не существуют). `apps/metronom/reference*` — только дизайн-референсы, не код.

## Стек и запуск
- Одно Next.js 16.3 приложение (App Router, React 19, TS 5.9), zustand (Метроном), React Context + localStorage (НИ), zod, Tailwind 4 (только НИ). Бэкенда и БД нет: всё в браузере, кроме `A/src/app/api/gigachat/route.ts` (GigaChat, облачный).
- Запуск: `npm run dev` в корне (проксирует в `A/`) → http://localhost:3000; `/` → `/ni`. Ещё: `build`, `typecheck`, `test` (vitest), `test:e2e` (playwright). Деплой — Vercel (`DEPLOY.md`).
- Тесты: `A/tests/unit/finance-core.test.ts`, `apply-campaign-closed.test.ts`; e2e: `p0`, `campaign-handoff`, `responsive`.

## Экраны
**Метроном** — один клиентский компонент на catch-all `A/src/app/(metronom)/[...slug]/page.tsx` → `A/src/metronom/components/metronome/prototype-app.tsx` (2250 строк, все экраны внутри). Маршруты — `A/src/metronom/lib/navigation/step-paths.ts`: `/metronom` (выбор профиля), `/login`, `/home`, `/intro`, `/sources`, `/processing`, `/obligations`, `/clarification`, `/safe-to-spend`, `/how-calculated`, `/envelopes[/detail]`, `/reserve-rule`, `/reserve-format`, `/transfer-confirm`, `/rule-active`, `/cycle/risk/*`, `/cycle/invoice/*`, `/cycle/backers/*`, `/cycle/invest/*`, `/cycle/fundraise/*`, `/credit-history[/products]`, `/campaign-handoff` (`campaign-handoff-screen.tsx`).

**НИ** — `A/src/app/(ni)/ni/<route>/page.tsx` (+ `_components/`): `/ni` (редирект по состоянию), `onboarding-intro`, `onboarding` (телефон, идентификация, тариф, подпись), `sandbox` (калькулятор сбора), `dashboard` («Контур доверия»), `campaigns`, `campaigns/new`, `campaigns/[id]` (закрытие → handoff), `crisis` («Пересматриваю стратегию», овердрафт), `rating` (рейтинг доверия), `storefront` (витрина банковских продуктов, не витрина бэкера), `products`, `ai-assistant`, `legal`, `history`, `chats` (заглушка). Общие UI — `A/src/components/ui/`.

## Расчёты Метронома (`A/src/metronom/`)
- B(t)/прогноз 30 дней, min-баланс, дата дефицита — `domain/finance/build-30-day-plan.ts` (`protectedRiskDates` захардкожены).
- Safe-to-Spend = счета − подтверждённые обязательства — `domain/finance/calculate-safe-to-spend.ts`.
- Ранжирование Risk/Cost/DebtLoad/Impact — `domain/finance/compare-actions.ts`.
- Policy — `domain/policy/authorize-action.ts` (40 строк, 3 правила, не deny-by-default, без журнала решений).
- Состояние, конверты, аудит — `domain/events/reducer.ts`, `domain/types.ts`, store `lib/demo/store.ts`. Конверты (`env_rent_payroll`, `env_backers`, `env_tax`, `env_supplier`) и большинство чисел — фикстуры `lib/demo/fixtures.ts`, `daily-cycle-scenarios.ts`, а не расчёт.
- LLM: `lib/gigachat/{client,provider,schemas}.ts`, шаблоны `lib/demo/fallback-responses.ts`, режим `NEXT_PUBLIC_LLM_MODE` (mock/live/auto).

## «Народные инвестиции»
- Состояние и сид: `A/src/state/AppStateContext.tsx`, `A/src/lib/mockData.ts`, типы `A/src/types/index.ts` (статусы сбора — русские строки: активна/реализовано/не хватило…; типы first/stability/crisis).
- Логика: `lib/sandboxCalc.ts`, `aiInsights.ts`, `tariffs.ts`, `niches.ts`, `historyEntries.ts`, `legalCards.ts`, `paymentProducts.ts`.
- Связь с ядром: `lib/handoff/emitCampaignClosed.ts` → localStorage `handoff:campaign-closed` → `metronom/lib/handoff/{campaign-closed,applyCampaignClosed}.ts` (обязательство «backers»). Две разные модели данных и два хранилища — нарушает правило 1.

## Альфа и «инвест» (`grep -rniE "альф|alfa|инвест"`, без reference/lock)
Видимых «Альфа» в коде нет (заменены на «банк» на этапе 0); остались идентификаторы:
- `metronom/domain/types.ts` (3: `alfa_account/acquiring/sbp`), `domain/events/reducer.ts` (5), `lib/demo/fixtures.ts` (12: `alfaAccount`, `src_alfa_*`), `lib/industry/build-industry-view-model.ts` (2), `components/metronome/prototype-app.tsx` (1, стр. 496), `lib/demo/daily-cycle-scenarios.ts` (1, `alfa_credit`).
«Инвест» в текстах:
- `metronom/components/metronome/prototype-app.tsx` — 384, 455, 459, 1298, 1627; `campaign-handoff-screen.tsx:77`; `lib/handoff/applyCampaignClosed.ts:29`; `lib/demo/fixtures.ts:204`; `lib/demo/daily-cycle-scenarios.ts:428`.
- `app/(ni)/layout.tsx:21` (metadata), `ni/onboarding-intro/page.tsx:20`, `ni/sandbox/_components/ResultScreen.tsx:70`, `lib/tariffs.ts:21`, `lib/legalCards.ts:44,51`.
- `tests/e2e/campaign-handoff.spec.ts:51`, `next.config.ts:3` (комментарий).
- Вне `A/src`: `DEPLOY.md`, `BASELINE.md`, корневой `INVENTORY.md`, `scripts/check-rebrand-diff.sh`, `A/reference/sandbox-design-export.html`, `apps/metronom/reference-full/**`.
Латиница `invest*` (grep 3.1 не ловит): `step-paths.ts` (`invest_*`), `types.ts`, `daily-cycle-scenarios.ts`, `industry/profiles.ts`, `prototype-app.tsx`; имя папки `apps/narodnye-investicii`. Правило 6: «проценты» — `prototype-app.tsx:680` (про овердрафт, не сбор — допустимо).

## Цвета
- Токены есть, но в двух независимых наборах: `A/src/app/(metronom)/globals.css` (`:root`, `--brand-primary #0a2896` и др.) и `A/src/app/(ni)/globals.css` (`:root` + `@theme inline`). Имена не совпадают с SPEC 3.2 (`--color-primary` и т.д. отсутствуют).
- HEX вне токенов: `(metronom)/globals.css` ~67 вне `:root`; `prototype-app.tsx` 29; `ResultScreen.tsx` 5; `lib/niches.ts` 3; `WalletSplitCard.tsx` 3; `icons.tsx` 2; `TrustRatingRing.tsx`, `RiskBanner.tsx`, `(metronom)/layout.tsx` по 1; Tailwind `[#…]` — 3.
- Красный как бренд: `--danger/--red-500 #ef3124`; в НИ токены `--accent-red/--color-red` уже указывают на синий, но классы `text-red/bg-red` используются в ~17 файлах НИ (`components/ui/BottomNav.tsx`, `crisis/*`, `campaigns/*` и др.). Статусных токенов success/warning/info нет (`--green #8fee52`, `--yellow`).

## SPEC разделы 2 и 4: что есть
| Пункт | Статус | Где / комментарий |
| --- | --- | --- |
| 2.1 Режим «Ритм» (StS, конверты, прогноз, 3 статуса) | частично | `BusinessStatus ok/risk/needs_clarification`; «Вопроса дня» как экрана нет; числа из фикстур |
| 2.1 Режим «План» | нет | — |
| 2.2 «Проверка крупной траты» + 4 варианта | частично | `compareActions` + `/cycle/fundraise/compare` (вариант «Новый сбор»), но не от покупки и не от min B(t) |
| 2.2 Нет кнопки «Собрать» на главной | нет | НИ — отдельное приложение со своей главной и `campaigns/new` |
| 2.3 Конечный автомат сбора | нет | только строковые статусы в `types/index.ts` |
| 2.4 Ваучер, одноразовый QR, эквайринг | нет | — |
| 2.5 Конверты «Награды бэкерам», «Налог со сбора» | частично | `env_backers`, `env_tax` — фикстуры; автосоздания от взносов нет |
| 2.6 Витрина для бэкера, «История обещаний» | нет | `storefront` — витрина продуктов банка |
| 2.7 `FEATURE_RECOVERY_CAMPAIGN` | нет | `crisis` открыт без флага |
| 2.7 Рейтинг доверия → История обещаний; уровни, лимит 300 000 ₽, «Оспорить» | частично | рейтинг/уровни в `rating`, `mockData.ts`; «Оспорить» нет |
| 4.1 Доменная модель + `tenant_id` | частично | Obligation, Envelope, CashEvent, ProposedAction, Audit есть; Campaign/Voucher/Supplier/PaymentDraft и `tenant_id` нет |
| 4.2 Policy Engine deny-by-default + `PolicyDecision` + тесты | частично | `authorize-action.ts` без журнала, правил 3–6 и тестов |
| 4.3 LLM: белый список, ПДн-детектор, сверка чисел, «без ИИ», локальная модель | частично | zod-схема и шаблоны есть; режим mock ≈ «без ИИ»; модель облачная (GigaChat); детектора и сверки нет |
| 4.4 Генератор синтетики (3 бизнеса, 6 мес., 3 сбора) | частично | 3 профиля (horeca/beauty/retail) статикой; генератора и истории нет |
| 4.5 Бэкенд (FastAPI+SQLite+docker) | нет | бэкенда нет |
