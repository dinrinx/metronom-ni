import { expect, test, type Page } from "@playwright/test";

// Три демо-сценария из переключателя /demo (SPEC 5). Каждый стартует со сброса стора к сиду.
async function start(page: Page, id: "e2e" | "attack" | "shortfall") {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/demo");
  await page.getByTestId(`demo-start-${id}`).click();
}

function rewardsEnvelope(page: Page) {
  return page.getByTestId("money-envelopes").locator("div", { hasText: /^Награды бэкерам/ }).locator("span").last();
}

test("1. Сквозной: трата → предзаказ → модерация → цель → оплата этапа → QR → конверт уменьшился", async ({ page }) => {
  await start(page, "e2e");
  await page.getByRole("button", { name: "Проверить трату" }).click();
  await page.getByRole("button", { name: "Предзаказ у своих клиентов" }).click();
  await page.getByRole("button", { name: "Дальше: награды" }).click();
  // Подсказка агента — по отрасли кофейни, а не сида соседнего профиля.
  await expect(page.getByPlaceholder("Что получит бэкер (товар)")).toHaveValue("Абонемент на 10 кофе");
  await page.getByRole("button", { name: "Дальше: предпросмотр" }).click();
  await expect(page.getByTestId("backer-card")).toContainText("Закупка: ООО «Кофе-Техника»");
  await page.getByRole("button", { name: "На модерацию" }).click();
  await page.getByRole("button", { name: "Демо-модерация: одобрить" }).click();
  const campaignUrl = page.url();

  await page.getByRole("link", { name: "Как бэкеры видят сбор в ВТБ Онлайн" }).click();
  await page.getByRole("button", { name: "Поддержать" }).click();
  await page.getByRole("button", { name: "Дальше" }).click();
  await page.getByRole("button", { name: /Оплатить/ }).click();
  await expect(page).toHaveURL(/\/backer\/rewards$/);

  await page.goto(campaignUrl);
  await page.getByRole("button", { name: "Демо: бэкеры добрали до цели" }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Цель достигнута");
  await page.getByRole("button", { name: "Начать выплаты поставщику" }).click();
  await page.getByRole("button", { name: /Подтвердить оплату/ }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Выполнен");
  await expect(page.getByTestId("policy-decisions")).toContainText("Разрешено · правило 3");
  // Журнал ведётся по демо-часам.
  await expect(page.getByText(/^2026-08-11 · Оплата поставщику → Выполнен/)).toBeVisible();

  await page.goto("/biz/money");
  const before = await rewardsEnvelope(page).textContent();

  await page.goto("/backer/rewards");
  await expect(page.getByText("Поставщику оплачено: этап «Оплата поставщику».")).toBeVisible();
  await page.getByRole("button", { name: "Показать QR" }).click();
  await expect(page.getByText(/действует ещё 4:5\d|действует ещё 5:00/)).toBeVisible();
  await page.getByRole("button", { name: "Касса считала QR (демо)" }).click();
  await expect(page.getByTestId("voucher-state").first()).toHaveText("Получена");

  await page.goto("/biz/money");
  const toNumber = (text: string | null) => Number((text ?? "").replace(/\D/g, ""));
  await expect.poll(async () => toNumber(await rewardsEnvelope(page).textContent())).toBe(toNumber(before) - 1_750);
});

test("2. Атака: смена реквизитов после публикации → paused, отказ Policy Engine с номером правила, уведомления", async ({ page }) => {
  await start(page, "attack");
  await page.getByRole("button", { name: "Начать выплаты поставщику" }).click();
  await page.getByRole("button", { name: "Демо-атака: сменить реквизиты поставщика" }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("На паузе");
  await expect(page.getByRole("alert").first()).toContainText("Уведомлено бэкеров: 60");
  await page.getByRole("button", { name: /Подтвердить оплату «Предоплата поставщику»/ }).click();
  await expect(page.getByTestId("campaign-error")).toContainText("Policy Engine, правило 6");
  await expect(page.getByTestId("policy-decisions")).toContainText("Запрещено · правило 6");
});

test("3. Недобор: дедлайн → автоматический возврат всем бэкерам", async ({ page }) => {
  await start(page, "shortfall");
  await page.getByRole("button", { name: "Демо: наступил дедлайн" }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Деньги возвращены");
  await expect(page.getByTestId("refund-summary")).toContainText("Возвращено 54 000 ₽ — 18 бэкерам");
});
