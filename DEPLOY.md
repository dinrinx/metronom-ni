# Деплой

Одно Next.js-приложение в `apps/narodnye-investicii`. Стартовый экран — Метроном (`/` → `/metronom`). Экраны «Народного предзаказа» открываются из Метронома, витрина бэкера — `/backer`, демо-сценарии — `/demo`.

## Переменные окружения

| Переменная | Значение |
| --- | --- |
| `NEXT_TELEMETRY_DISABLED` | `1` (уже стоит в скриптах `dev`, `build`, `start` и в Dockerfile) |
| `FEATURE_RECOVERY_CAMPAIGN` | `false` (по умолчанию); подставляется при сборке |
| `LLM_BASE_URL`, `LLM_MODEL` | Только для локальной OpenAI-совместимой модели (Ollama или vLLM). Пусто — шаблонный режим |

Облачных ключей нет и быть не должно (SPEC 4.6.1).

## Вариант 1. Docker / on-prem (основной для контура банка)

```bash
docker compose up --build        # из корня репозитория → http://localhost:3000
```

- Образ многоэтапный: `npm ci` → `next build` с `output: "standalone"` → в рабочий слой попадают только `server.js` и нужные файлы. Запуск под непривилегированным пользователем.
- Работает без интернета. Для сборки нужен npm-реестр или его зеркало. Перенос в закрытый контур: `docker save metronom-ni:local > metronom-ni.tar`, на месте `docker load < metronom-ni.tar` и `docker compose up`.

## Вариант 2. Node без Docker

```bash
cd apps/narodnye-investicii
npm ci
npm run build                    # postbuild копирует public и .next/static в .next/standalone
PORT=3000 HOSTNAME=0.0.0.0 npm start
```

## Вариант 3. Vercel (демо-стенд)

- Root Directory: `apps/narodnye-investicii`; Framework: Next.js; Install: `npm ci`; Build: `npm run build`.
- Переменные — из таблицы выше. `NI_ORIGIN` и `METRONOM_ORIGIN` больше не нужны.
- На Vercel (`VERCEL=1`) `output: "standalone"` не включается: платформа собирает Next своим сборщиком; `postbuild` в этом случае ничего не копирует.

## Проверка после деплоя

- `/` → `/metronom` (вопрос «Бизнес уже работает?»), `/ni` → `/`, `/ni/crisis` — 404.
- Отвечают 200: `/biz/plan`, `/biz/purchase`, `/ni/campaigns`, `/backer`, `/demo`.
- `POST /api/llm` без `LLM_*` возвращает шаблонный текст (`"source":"template"`).
- В HTML нет внешних URL (шрифты отдаются из `/_next/static/media`).
- Прогнать три сценария на `/demo`.

## Перед релизом

```bash
cd apps/narodnye-investicii
npm run lint && npm run typecheck && npm test && npm run build
npm run test:e2e                 # сам поднимает dev-сервер на 127.0.0.1:3000
```
