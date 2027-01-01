import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_API, mockApi } from "./mockApi";
import { fillConditions, nextStep, pickStart } from "./conditions";

async function mockGooglePlace(page: Page) {
  const json = (data: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
  await page.route(`${E2E_API}/v1/endpoints/autocomplete`, (route) =>
    route.fulfill(json({ attribution: "Google Maps", suggestions: [{ google_place_id: "gp-101", text: "台北101" }] })),
  );
  await page.route(`${E2E_API}/v1/endpoints/resolve`, (route) =>
    route.fulfill(json({ endpoint_id: null, google_place_id: "gp-101", in_service_area: true, location: { lat: 25.0339, lng: 121.5645 } })),
  );
}

test("其他地點：選定後顯示地點名稱，有取名時改顯示名字", async ({ page }) => {
  await mockApi(page);
  await mockGooglePlace(page);
  await page.goto("/planner");
  await nextStep(page);

  const start = page.getByRole("group", { name: "起點" });
  await start.getByRole("tab", { name: "其他地點" }).click();
  await start.getByPlaceholder("輸入地址或地點名稱").fill("台北");
  await start.getByRole("button", { name: "台北101" }).click();
  await expect(page.getByText("台北101", { exact: true })).toBeVisible();
  await expect(page.getByText("自訂地點")).toHaveCount(0);

  await page.getByRole("button", { name: "重新選擇" }).click();
  await start.getByRole("tab", { name: "其他地點" }).click();
  await start.getByLabel("幫這個地點取個名字").fill("家");
  await start.getByPlaceholder("輸入地址或地點名稱").fill("台北");
  await start.getByRole("button", { name: "台北101" }).click();
  await expect(page.getByText("家", { exact: true })).toBeVisible();
});

test("時間選單以 30 分鐘為單位", async ({ page }) => {
  await mockApi(page);
  await page.goto("/planner");
  for (const label of ["出發時間", "最晚回到終點"]) {
    const select = page.getByLabel(label);
    await expect(select.locator("option")).toHaveCount(48);
    await expect(select.locator('option[value="09:30"]')).toHaveCount(1);
    await expect(select.locator('option[value="09:15"]')).toHaveCount(0);
  }

  await fillConditions(page);
  await page.getByLabel("午睡").check();
  await expect(page.locator("#f-nap-s option")).toHaveCount(48);
  await expect(page.locator("#f-nap-e option")).toHaveCount(48);
});

for (const width of [320, 360, 560, 730, 1280]) {
  test(`孩子最多三位；新增按鈕與年齡選單維持同一列（寬度 ${width}px）`, async ({ page }) => {
    await mockApi(page);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/planner");
    await nextStep(page);
    await pickStart(page);
    await page.getByLabel("終點同起點").check();
    await nextStep(page);

    const ages = page.getByRole("combobox", { name: /位孩子年齡/ });
    const add = page.getByRole("button", { name: "新增孩子" });
    const middle = async (x: Locator) => {
      const box = (await x.boundingBox())!;
      return box.y + box.height / 2;
    };
    await add.click();
    await expect(ages).toHaveCount(2);
    expect(Math.abs((await middle(ages.first())) - (await middle(add)))).toBeLessThan(2);

    await add.click();
    await expect(ages).toHaveCount(3);
    await expect(add).toHaveCount(0);
    expect(Math.abs((await middle(ages.first())) - (await middle(ages.last())))).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

    await page.getByRole("button", { name: "移除第 2 位孩子" }).click();
    await expect(ages).toHaveCount(2);
    await expect(add).toBeVisible();
  });
}

test("起點搜尋欄的 × 會清除文字與結果，焦點留在搜尋欄", async ({ page }) => {
  await mockApi(page);
  await page.goto("/planner");
  await nextStep(page);
  const start = page.getByRole("group", { name: "起點" });
  const box = start.getByRole("searchbox");
  await box.fill("測試");
  await expect(start.getByRole("button", { name: /測試公園/ })).toBeVisible();
  await start.getByRole("button", { name: "清除搜尋文字" }).click();
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(start.getByRole("button", { name: /測試公園/ })).toHaveCount(0);
});
