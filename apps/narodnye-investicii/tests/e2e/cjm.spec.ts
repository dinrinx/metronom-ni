import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
});

test("CJM предпринимателя и бэкера: Хочу купить → варианты → мастер → модерация → витрина → Мои награды", async ({ page }) => {
  // 1. Вход: один вопрос → «Ритм».
  await page.goto("/biz");
  await page.getByRole("button", { name: "Бизнес уже работает" }).click();
  await page.getByRole("button", { name: /Кофейня/ }).click();
  await expect(page).toHaveURL(/\/biz\/today$/);
  await expect(page.getByTestId("day-status")).toContainText("Нужно уточнение");
  // «Вопрос дня»: подтверждение даты поставщика прямо на «Сегодня» — ядро пересчитывает Safe-to-Spend.
  const stsBefore = await page.getByTestId("today-sts").textContent();
  await page.getByTestId("day-status").getByRole("button", { name: /18 августа/ }).click();
  await expect(page.getByTestId("day-status")).toContainText("Всё под контролем");
  await expect(page.getByTestId("day-status")).toContainText("Дата поставщика подтверждена");
  await expect(page.getByTestId("today-sts")).not.toHaveText(stsBefore ?? "");
  await expect(page.getByTestId("campaign-card").first()).toBeVisible();

  // Конверты сбора во вкладке «Деньги».
  await page.getByRole("link", { name: "Деньги" }).click();
  await expect(page.getByTestId("money-envelopes")).toContainText("Награды бэкерам");
  await expect(page.getByTestId("money-envelopes")).toContainText("Налог со сбора");

  // 2. «Хочу купить» → проверка траты → 4 варианта.
  await page.getByRole("link", { name: "Цели" }).click();
  await page.getByRole("button", { name: "Хочу купить" }).click();
  await page.getByPlaceholder("Сумма покупки").fill("280000");
  await page.getByPlaceholder("Поставщик").fill("ООО «Кофе-Техника»");
  await page.getByRole("button", { name: "Проверить трату" }).click();
  const result = page.getByTestId("purchase-result");
  await expect(result).toContainText("Не хватает");
  await expect(result).toContainText("Отложить в конверт");
  await expect(result).toContainText("Рассрочка или лизинг");
  await expect(result).toContainText("Овердрафт или кредит ВТБ");
  await page.getByRole("button", { name: "Предзаказ у своих клиентов" }).click();

  // 3. Мастер: сумма и поставщик предзаполнены. Лимит «Новичка» 300 000 ₽ — 280 000 проходит.
  await expect(page.getByLabel("Сумма сметы")).toHaveValue("280000");
  await expect(page.getByLabel("Поставщик")).toHaveValue("ООО «Кофе-Техника»");
  await page.getByRole("button", { name: "Дальше: награды" }).click();
  await expect(page.getByTestId("wizard-impact")).toContainText("Нужно");
  await page.getByRole("button", { name: "Дальше: предпросмотр" }).click();
  await expect(page.getByTestId("backer-card")).toContainText("Условия возврата");
  await page.getByRole("button", { name: "На модерацию" }).click();

  // 4. Модерация в демо → сбор активен, виден на «Сегодня».
  await expect(page.getByTestId("campaign-state")).toHaveText("На модерации");
  await page.getByRole("button", { name: "Демо-модерация: одобрить" }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Идёт сбор");

  // 5. Витрина бэкера: строго по 2.6 — без Safe-to-Spend и показателей Метронома.
  await page.getByRole("link", { name: "Как бэкеры видят сбор в ВТБ Онлайн" }).click();
  const card = page.getByTestId("backer-card");
  await expect(card).toContainText("Закупка у «ООО «Кофе-Техника»»");
  await expect(card).toContainText("История обещаний");
  await expect(card).not.toContainText("Safe-to-Spend");
  await expect(card).not.toContainText("40702810");
  await page.getByRole("button", { name: "Поддержать" }).click();
  await page.getByRole("button", { name: "Дальше" }).click();
  await page.getByRole("button", { name: /Оплатить/ }).click();

  // 6. «Мои награды»: QR одноразовый, «Вернуть деньги» пока сбор идёт.
  await expect(page).toHaveURL(/\/backer\/rewards$/);
  await expect(page.getByTestId("voucher-state").first()).toHaveText("Ждёт выдачи");
  await page.getByRole("button", { name: "Показать QR" }).click();
  await expect(page.getByTestId("voucher-qr")).toBeVisible();
  await page.getByRole("button", { name: "Касса считала QR (демо)" }).click();
  await expect(page.getByTestId("voucher-state").first()).toHaveText("Получена");
  await page.getByPlaceholder("Отзыв о награде").fill("Всё пришло вовремя");
  await page.getByRole("button", { name: "Оставить отзыв" }).click();
  await expect(page.getByRole("status")).toHaveText("Спасибо за отзыв.");
});

test("режим «План»: не хватает X ₽ к дате Y → «Как закрыть» ведёт к вариантам", async ({ page }) => {
  await page.goto("/biz");
  await page.getByRole("button", { name: "Только запускаюсь" }).click();
  await page.getByRole("button", { name: "Построить прогноз" }).click();
  await expect(page.getByTestId("plan-gap")).toContainText("До запуска не хватает");
  await page.getByRole("button", { name: "Как закрыть" }).click();
  await expect(page).toHaveURL(/\/biz\/purchase\?amount=180000/);
});

test("бэкер может вернуть деньги до погашения, пока сбор идёт", async ({ page }) => {
  await page.goto("/backer");
  await page.getByRole("link", { name: /Летняя веранда/ }).click();
  await page.getByRole("button", { name: "Поддержать" }).click();
  await page.getByRole("button", { name: "Дальше" }).click();
  await page.getByRole("button", { name: /Оплатить/ }).click();
  await page.getByRole("button", { name: "Вернуть деньги" }).click();
  await expect(page.getByTestId("voucher-state").first()).toHaveText("Деньги возвращены");
});

test("«Пересматриваю стратегию» скрыт флагом FEATURE_RECOVERY_CAMPAIGN=false", async ({ page }) => {
  const response = await page.goto("/ni/crisis");
  expect(response?.status()).toBe(404);
});
