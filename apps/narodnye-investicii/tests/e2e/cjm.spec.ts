import { expect, test } from "@playwright/test";
import { reachSafeToSpend } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
});

test("запуск → онбординг Метронома → «Сегодня» → «Проверить трату» → варианты → создание сбора → сбор → назад в Метроном", async ({ page }) => {
  // Корень открывает Метроном; онбординг проходим на Beauty (активного сбора нет — на «Сегодня» вход в проверку траты).
  await page.goto("/");
  await expect(page).toHaveURL(/\/metronom$/);
  await reachSafeToSpend(page, "Beauty-студия");
  await expect(page.getByTestId("metronom-nav")).toContainText("Цели");

  await page.getByTestId("today-purchase-entry").click();
  await page.getByPlaceholder("Сумма покупки").fill("280000");
  await page.getByPlaceholder("Что покупаю").fill("Кресло для педикюра");
  await page.getByPlaceholder("Поставщик").fill("ООО «Бьюти-Оборудование»");
  await page.getByRole("button", { name: "Проверить трату" }).click();
  const result = page.getByTestId("purchase-result");
  await expect(result).toContainText("Отложить в конверт");
  await expect(result).toContainText("Рассрочка или лизинг");
  await expect(result).toContainText("Овердрафт или кредит ВТБ");
  await page.getByRole("button", { name: "Предзаказ у своих клиентов" }).click();

  // Экран создания сбора: сумма и название покупки предзаполнены.
  await expect(page.getByLabel("Сумма сметы")).toHaveValue("280000");
  await expect(page.getByPlaceholder("Название сбора")).toHaveValue("Кресло для педикюра");
  await page.getByRole("button", { name: "Дальше: награды" }).click();
  await page.getByRole("button", { name: "Дальше: предпросмотр" }).click();
  await page.getByRole("button", { name: "На модерацию" }).click();

  // Экран сбора НИ: модерация в демо, взнос бэкера.
  await expect(page).toHaveURL(/\/ni\/campaigns\/.+\?from=metronom$/);
  await page.getByRole("button", { name: "Демо-модерация: одобрить" }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Идёт сбор");
  await page.getByRole("button", { name: /Демо: бэкер поддержал/ }).click();

  // «Назад» возвращает в Метроном: карточка сбора на «Сегодня», конверты сбора в стопке.
  await page.getByRole("link", { name: "Назад" }).click();
  await expect(page).toHaveURL(/\/safe-to-spend$/);
  await expect(page.getByTestId("today-campaign-card")).toContainText("Кресло для педикюра");
  await expect(page.getByTestId("today-campaign-card")).toContainText("Идёт сбор");
  await expect(page.getByTestId("live-envelopes-stack")).toContainText("Награды бэкерам");
  await expect(page.getByTestId("live-envelopes-stack")).toContainText("Налог со сбора");

  // Вкладка «Цели»: «Проверить трату» + мои сборы; «Назад» — в Метроном.
  await page.getByTestId("metronom-nav").getByRole("button", { name: "Цели" }).click();
  await expect(page).toHaveURL(/\/ni\/campaigns$/);
  await expect(page.getByTestId("goals-purchase-entry")).toBeVisible();
  await expect(page.getByText("Кресло для педикюра")).toBeVisible();
  await page.getByTestId("back-to-metronom").click();
  await expect(page).toHaveURL(/\/safe-to-spend$/);
});

test("повторный запуск: онбординг пройден — корень сразу открывает «Сегодня»", async ({ page }) => {
  await reachSafeToSpend(page, "Beauty-студия");
  await page.goto("/");
  await expect(page).toHaveURL(/\/safe-to-spend$/);
});

test("режим «План»: «Только запускаюсь» → пять полей → «не хватает X ₽ к дате Y» → «Как закрыть» → варианты; повторный запуск открывает «План»", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("start-plan-mode").getByRole("button").click();
  await expect(page).toHaveURL(/\/biz\/plan$/);
  await page.getByRole("button", { name: "Построить прогноз" }).click();
  await expect(page.getByTestId("plan-gap")).toContainText(/До запуска не хватает .+ к /);

  await page.getByRole("button", { name: "Как закрыть" }).click();
  await expect(page).toHaveURL(/\/biz\/purchase\?amount=180000/);
  await page.getByPlaceholder("Поставщик").fill("ООО «Мебель-Старт»");
  await page.getByRole("button", { name: "Проверить трату" }).click();
  await expect(page.getByTestId("purchase-result")).toContainText("Предзаказ у своих клиентов");

  // «Назад в Метроном» и повторный запуск возвращают на «Сегодня» режима «План».
  await page.getByRole("link", { name: "Назад" }).click();
  await expect(page).toHaveURL(/\/biz\/plan$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/biz\/plan$/);
  await expect(page.getByTestId("plan-gap")).toBeVisible();

  // Переход в «Ритм» — обратно к онбордингу Метронома.
  await page.getByRole("button", { name: /перейти в «Ритм»/ }).click();
  await expect(page).toHaveURL(/\/metronom$/);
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
