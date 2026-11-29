import { expect, test } from "@playwright/test";

// Офлайн (SPEC 4.6 п. 2): любые запросы не на localhost блокируются и считаются. Сквозной сценарий должен пройти,
// а внешних запросов — ноль (шрифты, скрипты, телеметрия, LLM — всё локально).
test("сквозной сценарий без внешней сети: ни одного запроса за пределы localhost", async ({ page }) => {
  const external: string[] = [];
  await page.route("**/*", (route) => {
    const { hostname } = new URL(route.request().url());
    if (hostname === "127.0.0.1" || hostname === "localhost") return route.continue();
    external.push(route.request().url());
    return route.abort();
  });

  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/demo");
  await page.getByTestId("demo-start-e2e").click();
  await page.getByRole("button", { name: "Проверить трату" }).click();
  await page.getByRole("button", { name: "Предзаказ у своих клиентов" }).click();
  await page.getByRole("button", { name: "Дальше: награды" }).click();
  await page.getByRole("button", { name: "Дальше: предпросмотр" }).click();
  await page.getByRole("button", { name: "На модерацию" }).click();
  await page.getByRole("button", { name: "Демо-модерация: одобрить" }).click();
  await page.getByRole("button", { name: "Демо: бэкеры добрали до цели" }).click();
  await page.getByRole("button", { name: "Начать выплаты поставщику" }).click();
  await page.getByRole("button", { name: /Подтвердить оплату/ }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Выполнен");
  await page.goto("/safe-to-spend");
  await expect(page.getByTestId("live-envelopes-stack")).toContainText("Налог со сбора");

  expect(external).toEqual([]);
});
