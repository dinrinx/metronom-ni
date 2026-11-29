import { expect, test, type Page } from "@playwright/test";
import { applyCollectLedger, buildCollectLedger } from "../../src/metronom/domain/collect/envelopes";
import { calculateSafeToSpend, calculateTotalCommitted } from "../../src/metronom/domain/finance/calculate-safe-to-spend";
import { COLLECT_SEED } from "../../src/metronom/lib/demo/collect-seed";
import { createInitialState } from "../../src/metronom/lib/demo/fixtures";
import { formatMoney } from "../../src/metronom/lib/formatting";

async function openHorecaCampaign(page: Page, id: string) {
  await page.setViewportSize({ width: 393, height: 852 });
  // Выбираем профиль HoReCa в самом НИ, без подмены localStorage.
  await page.goto("/ni/dashboard");
  await page.getByRole("button", { name: "Понятно" }).click();
  await page.getByRole("button", { name: "HoReCa" }).click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("metronom-app") ?? "{}").state?.ni?.activeProfileId))
    .toBe("horeca");
  await page.goto(`/ni/campaigns/${id}`);
}

test("сбор из «Народного предзаказа» создаёт конверты в Метрономе через общий стор", async ({ page }) => {
  await openHorecaCampaign(page, "horeca-espresso");
  await expect(page.getByTestId("campaign-state")).toHaveText("Цель достигнута");
  await page.getByRole("button", { name: "Открыть в Метрономе" }).click();
  await page.waitForURL("**/campaign-handoff");

  const campaigns = Object.values(COLLECT_SEED.campaigns).filter((c) => c.tenantId === "horeca");
  const ledger = buildCollectLedger(campaigns, Object.values(COLLECT_SEED.vouchers), { regime: "usn6" });
  const initial = createInitialState("horeca");
  const expectedSafe = calculateSafeToSpend(
    initial.currentAccountsTotal,
    calculateTotalCommitted(applyCollectLedger(initial, ledger).obligations),
  );

  await expect(page.getByRole("heading", { name: /Сбор «Вторая кофемашина для точки»\. Пришло/ })).toBeVisible();
  await expect(page.getByTestId("handoff-rewards")).toHaveText(formatMoney(ledger.rewards.amount));
  await expect(page.getByTestId("handoff-tax")).toHaveText(formatMoney(ledger.tax.amount));
  await expect(page.getByTestId("handoff-safe-to-spend")).toHaveText(formatMoney(expectedSafe));
  await page.getByRole("button", { name: "Подтвердить и зарезервировать" }).click();

  await expect(page).toHaveURL(/\/safe-to-spend$/);
  await expect(page.locator(".free-amount")).toHaveText(formatMoney(expectedSafe));
  await expect(page.getByTestId("live-envelopes-stack")).toContainText(formatMoney(ledger.rewards.amount));
  await expect(page.getByText(`из них кампания «Народный предзаказ» — ${formatMoney(ledger.rewards.amount)}`)).toBeVisible();

  // Один стор и один ключ: событие снято, отдельных ключей передачи нет.
  const storage = await page.evaluate(() => ({ keys: Object.keys(localStorage), app: JSON.parse(localStorage.getItem("metronom-app") ?? "{}") }));
  expect(storage.app.state.pendingHandoff).toBeNull();
  expect(storage.keys).not.toContain("handoff:campaign-closed");
  expect(storage.keys).not.toContain("kontur-doveria-state");
});

test("атака: смена реквизитов после публикации → пауза, выплата отклонена, бэкеры уведомлены", async ({ page }) => {
  await openHorecaCampaign(page, "horeca-espresso");
  await page.getByRole("button", { name: "Начать выплаты поставщику" }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Оплата поставщику");
  await page.getByRole("button", { name: "Демо-атака: сменить реквизиты поставщика" }).click();

  await expect(page.getByTestId("campaign-state")).toHaveText("На паузе");
  await expect(page.getByRole("alert").first()).toContainText("Уведомлено бэкеров: 60");
  await page.getByRole("button", { name: /Подтвердить оплату «Предоплата поставщику»/ }).click();
  await expect(page.getByTestId("campaign-error")).toContainText("правило 6");
  await expect(page.getByTestId("policy-decisions")).toContainText("Запрещено · правило 6");
});

test("недобор к дедлайну → автоматический возврат всем бэкерам", async ({ page }) => {
  await openHorecaCampaign(page, "horeca-terrace");
  await expect(page.getByTestId("campaign-state")).toHaveText("Идёт сбор");
  await page.getByRole("button", { name: "Демо: наступил дедлайн" }).click();
  await expect(page.getByTestId("campaign-state")).toHaveText("Деньги возвращены");
});

test("the site root opens the Метроном cabinet, старые зоны доступны", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/biz(\/|$)/);
  await expect(page.getByText("Ваш бизнес уже работает?")).toBeVisible();
  await page.goto("/metronom");
  await expect(page.getByText("Выбери профиль")).toBeVisible();
});
