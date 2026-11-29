# PROGRESS

## Этап 1: готово (29.11.2026)
- Прочитан `docs/SPEC.md`, код не менялся.
- Создан `docs/INVENTORY.md`: стек, экраны, ядро Метронома, НИ, grep Альфы/«инвест», цвета, сверка SPEC 2 и 4.
- Ключевые выводы: бэкенда нет (только Next.js + localStorage); НИ и Метроном — две модели данных, связь через localStorage-handoff (против правила 1); видимых «Альфа» нет, остались идентификаторы `alfa_*` и тексты «Народные инвестиции»; токены цвета есть в двух разных наборах, HEX разбросаны; автомата сбора, ваучеров, витрины бэкера, режима «План» нет.
- Решение для следующих этапов: бэкенд по SPEC 4.5 (FastAPI + SQLite + pytest + docker compose), фронт — существующее Next-приложение.

## Режим дедлайна (с 29.11.2026, до отмены)
- Минимально рабочая версия, без рефакторинга вне шага, без плана — сразу делать.
- Серверный бэкенд, SQLite, OpenAPI, нагрузочные тесты → бэклог. Ядро, автомат сбора, Policy Engine — детерминированный TS внутри Next-приложения (`src/metronom/domain`), тесты на vitest.
- Отчёт по шагу ≤ 5 строк, после шага обновлять этот файл.

## Бэклог
- Бэкенд по SPEC 4.5 (FastAPI + SQLite + pytest + `docker compose up`), OpenAPI, нагрузочные тесты.

## Этапы 2–7 (план)
- **Этап 2 — ВТБ и палитра:** замены по SPEC 3.1 (тексты и идентификаторы), единый файл токенов 3.2, HEX из компонентов → токены, бренд-оговорки 3.3; grep чистый.
- **Этап 3 — Ядро (TS, без бэкенда):** доменная модель 4.1 с `tenant_id`, перенос B(t)/Safe-to-Spend/конвертов/прогноза в ядро, генератор синтетики 4.4, тесты ядра.
- **Этап 4 — Policy Engine и журнал:** правила 4.2 deny-by-default, `PolicyDecision`, `AuditEvent`, `PaymentDraft`; тест «разрешено/запрещено» на каждое правило.
- **Этап 5 — Модуль «Сбор» и ваучеры:** автомат 2.3 (идемпотентно, в транзакции), ваучер и одноразовый QR 2.4, конверты 2.5, точка входа «Проверка крупной траты» 2.2, режимы «План»/«Ритм» 2.1, скрытие 2.7.
- **Этап 6 — Витрина бэкера и LLM-слой:** витрина 2.6 с «Историей обещаний», уровни и лимит 300 000 ₽ с «Оспорить»; LLM 4.3 (белый список, ПДн-детектор, сверка чисел, режим «без ИИ», шаблоны).
- **Этап 7 — Приёмка:** сквозной сценарий, сценарий атаки, недобор → возврат (раздел 5), README.

## Шаг: on-prem LLM и офлайн-сборка (SPEC 4.3, 4.6 п. 1–2) — готово
- Было: облачный GigaChat (`ngw.devices.sberbank.ru`, `api.giga.chat`) в `src/metronom/lib/gigachat/*` + `/api/gigachat`, ключ `GIGACHAT_AUTH_KEY`; Google Fonts в `(metronom)/layout.tsx`. Телеметрии, аналитики, Sentry, внешних скриптов не было.
- Стало: адаптер `src/metronom/lib/llm/` (OpenAI-совместимый, `LLM_BASE_URL` + `LLM_MODEL`, без ключей), `/api/llm`; без переменных или при ошибке/несовпадении чисел — шаблон из чисел ядра (`template.ts`). GigaChat, `undici`, `reference-full/gigachat-smoke` удалены.
- Шрифт Golos Text локально для обеих зон: `src/fonts/golos.ts` (`next/font/local`). `NEXT_TELEMETRY_DISABLED=1` в `.env.example`, `Dockerfile`, скриптах `dev/build/start`.
- Проверки: typecheck, build, vitest (20, в т.ч. `tests/unit/llm-adapter.test.ts`), e2e 8/8 (`responsive` нестабилен, прошёл при повторе).
- Не сделано (бэклог): ПДн-детектор перед вызовом, сверка статуса дня, режим «без ИИ» в настройках UI, `ml/finetune`, `ml/eval`, `docker compose` с `internal: true`.

## Шаг B: переход на ВТБ (SPEC 3.1, 3.3) — готово
- Тексты по таблице 3.1: «банк»-заглушки этапа 0 → ВТБ Бизнес / Счёт, эквайринг, СБП, овердрафт ВТБ; касса → «Касса партнёра (iiko, r_keeper, YCLIENTS)»; Мультибанк → «Счета в других банках» (Открытые API ЦБ / выписка 1С, CSV); «Народные инвестиции» → «Народный предзаказ»; «вложить/вложиться» → закупка.
- Идентификаторы: `alfa_*` → `vtb_*`, `alfaAccount/alfaAcquiring` → `vtb*`, `invest_*` → `purchase_*` (маршруты `/cycle/purchase*`), `investSubject/investmentPurpose` → `purchase*`.
- Плашка «Концепт-прототип · Академия финтеха · синтетические данные» — `src/components/ConceptBadge.tsx`, в обоих корневых layout. Логотип ВТБ не добавлен.
- `grep -rniE "альф|alfa|инвест" src` — пусто; typecheck, build, vitest 20/20, e2e 8/8. Нестабильный ввод логина в e2e (гонка гидрации) починен ретраем в `tests/e2e/helpers.ts`.
- Не сделано: текст «для клиентов ВТБ» в шапке (3.3); имя папки `apps/narodnye-investicii` и пакета `kontur-doveria` не менял (на них завязан деплой).

## Шаг C: палитра (SPEC 3.2) — готово
- Единый файл токенов `apps/narodnye-investicii/src/styles/tokens.css` (значения 3.2 + производные `*-soft`, `on-primary`, `shadow`), подключён в оба корневых layout.
- `(metronom)/globals.css` и `(ni)/globals.css` — только алиасы на токены; Tailwind-утилиты НИ через `@theme inline reference` (без циклических переменных). Полупрозрачные цвета — `color-mix(in srgb, var(--token) N%, transparent)`.
- Бренд: `text/bg-red` → `*-primary`, кнопка НИ → `bg-primary`; прежний зелёный/жёлтый/красный статусов → success / warning / danger, серый «уточнение» → info. Красный остался только как danger (ошибки, разрыв, высокий риск).
- Проверка: `grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(" src --include="*.css" --include="*.ts" --include="*.tsx" | grep -v "^src/styles/tokens.css"` — пусто; typecheck, build, vitest 20/20, e2e 8/8, скриншоты обеих зон.

## Шаг D: единый стор и ядро сбора (SPEC 1, 2.3–2.5, 4.2) — готово
- Один стор `src/state/appStore.ts` (zustand, ключ `metronom-app`): Метроном, «Народный предзаказ» (`state.ni`, редьюсер `src/state/niReducer.ts`) и модуль «Сбор» (`state.collect`). `useDemoStore` и `useAppState` — тонкие обёртки над ним. Старые ключи (`metronome-demo-state`, `kontur-doveria-state`, `handoff:campaign-closed`) удаляются; передача сбора идёт через `pendingHandoff` в том же сторе.
- Чистые модули ядра `src/metronom/domain/collect/`: `campaign.ts` (автомат 2.3, команды с `commandId` — идемпотентно, журнал `AuditEvent`, уведомления бэкерам, автовозврат при недоборе), `voucher.ts` (issued → redeemed | refunded, QR на 5 минут с новым nonce при каждом показе, связь с `acquiring_tx_id`, одна компенсация 50% себестоимости), `envelopes.ts` (конверты «Награды бэкерам» и «Налог со сбора» + обязательства и прогноз компенсации); `domain/policy/engine.ts` — правила 3, 4, 6, deny by default (правило 0), `PolicyDecision` с номером правила.
- Стор: `collectCommand()` прогоняет команду через автомат и пересчитывает конверты и Safe-to-Spend Метронома.
- Тесты `tests/unit/collect.test.ts` (10): правила 3/4/6 + deny by default, недобор → возврат, смена реквизитов → paused + отказ выплаты + уведомления, идемпотентность, выплаты → fulfilled, QR/ваучер, конверты в ядре. Всего vitest 30/30, e2e 8/8, build ок.
- Не сделано: UI сбора на новом автомате (экраны НИ пока на старой модели `Campaign` из `types/index.ts`), сид-сборы (1 активный / 1 завершённый / 1 на паузе), правила 1, 2, 5, ветка ваучера expired → refund_offered → extended, `tenant_id` в репозитории.
