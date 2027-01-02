import { expect, test, type Page } from "@playwright/test";
import { CENTER, MUSEUM, mockApi } from "./mockApi";
import { searchCandidates } from "./conditions";

const noHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("候選頁桌機：訪客沒有地圖欄也沒有登入提示；加入其他景點在右欄、沒有旅宿；底部列直接列出已選名稱，按 × 移除", async ({ page }) => {
  const api = await mockApi(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/planner");
  await searchCandidates(page);

  await expect(page.getByText(/後可以在地圖上看景點位置/)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "登入後可查看地圖" })).toHaveCount(0);
  const list = await page.getByRole("region", { name: "候選景點清單" }).boundingBox();
  const add = await page.getByRole("heading", { name: "加入其他景點" }).boundingBox();
  expect(add!.x).toBeGreaterThanOrEqual(list!.x + list!.width);
  await expect(page.getByRole("heading", { name: "終點附近旅宿" })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "切換列表或地圖" })).toHaveCount(0);

  await page.getByRole("checkbox", { name: `選擇${MUSEUM.name}` }).check();
  await page.getByRole("checkbox", { name: `選擇${CENTER.name}` }).check();
  await expect(page.getByText("已選 2／5")).toBeVisible();
  const chips = page.getByRole("list", { name: "已選景點" });
  await expect(chips.getByText(MUSEUM.name)).toBeVisible();
  await expect(page.getByRole("button", { name: "查看" })).toBeHidden();

  await chips.getByRole("button", { name: `取消選擇${MUSEUM.name}` }).click();
  await expect(chips.getByText(MUSEUM.name)).toHaveCount(0);
  await expect(chips.getByRole("button", { name: `取消選擇${CENTER.name}` })).toBeFocused();
  await expect(page.getByRole("checkbox", { name: `選擇${MUSEUM.name}` })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: `選擇${CENTER.name}` })).toBeChecked();
  expect(await noHorizontalScroll(page)).toBe(true);
  expect(api.called("/v1/trips/sort")).toHaveLength(0);
  expect(api.unexpected).toEqual([]);
});

test("手機：訪客候選頁只有列表；行程頁沒有地圖切換，只顯示一行登入提示；訪客全程不載入 Google 地圖", async ({ page }) => {
  const api = await mockApi(page);
  const mapRequests: string[] = [];
  await page.route("https://maps.googleapis.com/**", (route) => {
    mapRequests.push(route.request().url());
    return route.abort();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/planner");
  await searchCandidates(page);

  await expect(page.getByRole("group", { name: "切換列表或地圖" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "候選景點清單" })).toBeVisible();
  await expect(page.getByText("登入後享有一鍵開啟導航、地圖路線")).toHaveCount(0);

  await page.getByRole("checkbox", { name: `選擇${MUSEUM.name}` }).check();
  await expect(page.getByRole("button", { name: "自動排出行程" })).toBeInViewport();
  await page.getByRole("button", { name: "自動排出行程" }).click();

  await expect(page.getByRole("heading", { name: "時間軸" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "時間軸" })).toBeInViewport();
  await expect(page.getByRole("group", { name: "切換時間軸或地圖" })).toHaveCount(0);
  await expect(page.getByText("登入後享有一鍵開啟導航、地圖路線")).toBeVisible();

  expect(mapRequests).toEqual([]);
  expect(api.unexpected).toEqual([]);
});

test("調整停留時間後：出現「有調整，尚未檢查」，時間軸隱藏，且不自動呼叫檢查", async ({ page }) => {
  const api = await mockApi(page);
  await page.goto("/planner");
  await searchCandidates(page);
  await page.getByRole("checkbox", { name: `選擇${MUSEUM.name}` }).check();
  await page.getByRole("button", { name: "自動排出行程" }).click();
  await expect(page.getByRole("heading", { name: "時間軸" })).toBeVisible();

  await page.getByRole("button", { name: "調整順序與時間" }).click();
  await page.getByLabel(`${MUSEUM.name}停留時間（分鐘）`).selectOption("120");
  await expect(page.getByText("有調整，尚未檢查")).toBeVisible();
  await expect(page.getByRole("heading", { name: "時間軸" })).toHaveCount(0);
  expect(api.called("/v1/trips/check")).toHaveLength(0);
});

for (const width of [320, 375, 768, 1024]) {
  test(`寬度 ${width}px：候選頁與行程頁沒有水平捲動`, async ({ page }) => {
    await mockApi(page);
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/planner");
    await searchCandidates(page);
    await page.getByRole("checkbox", { name: `選擇${MUSEUM.name}` }).check();
    expect(await noHorizontalScroll(page)).toBe(true);
    await page.getByRole("button", { name: "自動排出行程" }).click();
    await expect(page.getByRole("heading", { name: "時間軸" })).toBeVisible();
    expect(await noHorizontalScroll(page)).toBe(true);
    await page.getByRole("button", { name: "調整順序與時間" }).click();
    await expect(page.getByRole("button", { name: "完成" })).toBeVisible();
    expect(await noHorizontalScroll(page)).toBe(true);
  });
}

test("訪客行程頁：出遊準備清單在登入提示與收藏之間；桌機在右欄，手機為單欄", async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/planner");
  await searchCandidates(page);
  await page.getByRole("checkbox", { name: `選擇${MUSEUM.name}` }).check();
  await page.getByRole("button", { name: "自動排出行程" }).click();
  const timeline = page.getByRole("region", { name: "時間軸" });
  const hint = page.getByText("登入後享有一鍵開啟導航、地圖路線");
  const packing = page.getByRole("region", { name: /出遊準備清單/ });
  const save = page.getByRole("region", { name: "收藏" });
  await expect(packing).toBeVisible();
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const [tl, h, p, sv] = await Promise.all([timeline, hint, packing, save].map((x) => x.boundingBox()));
    expect(p!.y).toBeGreaterThan(h!.y + h!.height);
    expect(sv!.y).toBeGreaterThan(p!.y + p!.height);
    if (width === 1280) expect(p!.x).toBeGreaterThan(tl!.x + tl!.width);
    else expect(p!.y).toBeGreaterThan(tl!.y + tl!.height);
  }
});

test("平板 1024：單欄，訪客沒有地圖也沒有列表／地圖切換，加入其他景點在候選之後", async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/planner");
  await searchCandidates(page);

  const list = await page.getByRole("region", { name: "候選景點清單" }).boundingBox();
  const add = await page.getByRole("heading", { name: "加入其他景點" }).boundingBox();
  expect(list!.width).toBeGreaterThanOrEqual(600);
  expect(add!.y).toBeGreaterThan(list!.y + list!.height);
  await expect(page.getByRole("group", { name: "切換列表或地圖" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "登入後可查看地圖" })).toHaveCount(0);
});

test("手機：候選頁不顯示旅宿，加入其他景點在候選之後，沒有左右捲動", async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/planner");
  await searchCandidates(page);

  const list = await page.getByRole("region", { name: "候選景點清單" }).boundingBox();
  const add = await page.getByRole("heading", { name: "加入其他景點" }).boundingBox();
  expect(add!.y).toBeGreaterThan(list!.y + list!.height);
  await expect(page.getByRole("heading", { name: "終點附近旅宿" })).toHaveCount(0);
  await expect(page.getByText("附近沒有可列出的旅宿")).toHaveCount(0);
  expect(await noHorizontalScroll(page)).toBe(true);
});

test("行程頁：調整模式中上移／下移後焦點留在同一景點並播報新順序；有調整後才出現主要的「檢查這個行程」，取消會還原", async ({ page }) => {
  const api = await mockApi(page);
  await page.goto("/planner");
  await searchCandidates(page);
  await page.getByRole("checkbox", { name: `選擇${MUSEUM.name}` }).check();
  await page.getByRole("checkbox", { name: `選擇${CENTER.name}` }).check();
  await page.getByRole("button", { name: "自動排出行程" }).click();
  await expect(page.getByRole("heading", { name: "時間軸" })).toBeVisible();

  const check = page.getByRole("button", { name: "檢查這個行程" });
  await expect(check).toHaveCount(0);
  await page.getByRole("button", { name: "調整順序與時間" }).click();
  const editor = page.getByRole("region", { name: "調整順序與時間" });
  await expect(editor.getByRole("button", { name: "完成" })).toBeVisible();
  await expect(check).toHaveCount(0);

  const first = (await editor.locator("li strong").first().textContent())!;
  await editor.getByRole("button", { name: `將${first}往後移` }).click();
  await expect(editor.getByRole("button", { name: `將${first}往前移` })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: `${first} 已移到第 2 個` })).toBeAttached();
  await expect(editor.locator("li strong").nth(1)).toHaveText(first);
  await expect(editor.getByText("有調整，尚未檢查")).toBeVisible();
  await expect.poll(() => check.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(32, 33, 36)");
  expect(api.called("/v1/trips/check")).toHaveLength(0);

  await editor.getByRole("button", { name: "取消" }).click();
  await expect(page.getByRole("heading", { name: "時間軸" })).toBeVisible();
  await page.getByRole("button", { name: "調整順序與時間" }).click();
  await expect(page.getByRole("region", { name: "調整順序與時間" }).locator("li strong").first()).toHaveText(first);
  expect(api.called("/v1/trips/check")).toHaveLength(0);
});
