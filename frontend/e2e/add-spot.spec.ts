import { expect, test, type Page } from "@playwright/test";
import type { components } from "../src/lib/api/schema";
import { E2E_API, MUSEUM, ZOO, candidateResponse, mockApi } from "./mockApi";
import { searchCandidates } from "./conditions";

type S = components["schemas"];

async function withCandidates(page: Page, patch: (date: string) => Partial<S["CandidateResponse"]>) {
  await page.route(`${E2E_API}/v1/trips/candidates`, async (route) => {
    const body = route.request().postDataJSON() as { query_id: string; conditions: { date: string } };
    const res = { ...candidateResponse(body.query_id), ...patch(body.conditions.date) };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(res) });
  });
}

const many = (n: number): S["CandidateOut"][] =>
  Array.from({ length: n }, (_, i) => ({
    ...MUSEUM,
    place_id: `0190a000-0000-7000-8000-0000000003${String(i).padStart(2, "0")}`,
    name: `分頁景點${i + 1}`,
  }));

function startWeather(date: string): S["WeatherOut"] {
  const part = { label: "日間", start: `${date}T07:00:00+08:00`, end: `${date}T19:00:00+08:00`, percent: 20, type: "RAIN" };
  return {
    status: "not_requested",
    max_precipitation_percent: 20,
    threshold_percent: 60,
    location: "start",
    note: null,
    explanation: "",
    source: "google",
    uncovered: [],
    parts: [part],
    rain_filter: false,
    areas: [
      { label: "臺北市中正區", roles: ["start", "end"], status: "not_triggered", max_precipitation_percent: 20, parts: [part], uncovered: [], note: null },
    ],
  };
}

test("候選分頁：每頁 10 個，第一頁只有下一頁、中間兩個都有、最後一頁只有上一頁；換頁後勾選保留", async ({ page }) => {
  await mockApi(page);
  await withCandidates(page, () => ({ candidates: many(23), candidate_count: 23 }));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/planner");
  await searchCandidates(page);

  const pager = page.getByRole("navigation", { name: "候選景點分頁" });
  await expect(pager.getByRole("status")).toHaveText("第 1 頁，共 3 頁");
  await expect(pager.getByRole("button", { name: "上一頁" })).toHaveCount(0);
  const lastCard = page.getByRole("heading", { name: "分頁景點10", exact: true });
  await expect(lastCard).toBeVisible();
  expect((await pager.boundingBox())!.y).toBeGreaterThan((await lastCard.boundingBox())!.y);
  await expect(page.getByRole("heading", { name: "分頁景點11", exact: true })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "選擇分頁景點1", exact: true }).check();

  await pager.getByRole("button", { name: "下一頁" }).click();
  await expect(pager.getByRole("status")).toHaveText("第 2 頁，共 3 頁");
  await expect(pager.getByRole("button", { name: "上一頁" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "分頁景點11", exact: true })).toBeInViewport();
  await expect(page.getByText("已選 1／5")).toBeVisible();

  await pager.getByRole("button", { name: "下一頁" }).click();
  await expect(pager.getByRole("status")).toHaveText("第 3 頁，共 3 頁");
  await expect(pager.getByRole("button", { name: "下一頁" })).toHaveCount(0);
  await expect(pager.getByRole("button", { name: "上一頁" })).toBeVisible();
  await expect(page.getByRole("region", { name: "候選景點清單" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "分頁景點21", exact: true })).toBeInViewport();
  await expect(page.getByRole("heading", { name: "分頁景點23", exact: true })).toBeVisible();
});

test("候選不到 11 個時沒有分頁按鈕，也沒有營業時間的共同提醒", async ({ page }) => {
  await mockApi(page);
  await page.goto("/planner");
  await searchCandidates(page);
  await expect(page.getByRole("navigation", { name: "候選景點分頁" })).toHaveCount(0);
  await expect(page.getByText(/營業時間會在排序或檢查行程時確認/)).toHaveCount(0);
});

test("起點與終點不同時，卡片寫較近的一端；來回行程寫直線距離", async ({ page }) => {
  await mockApi(page);
  await withCandidates(page, () => ({
    candidates: [
      { ...MUSEUM, distance_m: 1200, end_distance_m: 60500, reasons: [{ code: "nearby", message: "" }] },
      { ...MUSEUM, place_id: "0190a000-0000-7000-8000-000000000031", name: "終點旁景點", distance_m: 61000, end_distance_m: 800, reasons: [{ code: "near_end", message: "" }] },
    ],
  }));
  await page.goto("/planner");
  await searchCandidates(page);
  const near = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: MUSEUM.name }) });
  const far = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "終點旁景點" }) });
  await expect(near.getByText("離起點 1.2 km")).toBeVisible();
  await expect(far.getByText("離終點 0.8 km")).toBeVisible();
  await expect(far.getByText("離終點近")).toBeVisible();
});

test("加入其他景點：搜尋後選擇，底部列和已加入清單都有它；沿途天氣加上它所在的區；按 × 移除", async ({ page }) => {
  const api = await mockApi(page);
  await withCandidates(page, (date) => ({ weather: startWeather(date) }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/planner");
  await searchCandidates(page);

  const card = page.getByRole("region", { name: "加入其他景點" });
  await card.getByRole("searchbox", { name: "搜尋景點名稱" }).fill("動物園");
  const results = card.getByRole("list", { name: "搜尋結果" });
  await expect(results.getByText(ZOO.name)).toBeVisible();
  await expect(results.getByText("新竹市東區")).toBeVisible();
  await results.getByText(ZOO.name).click();
  const zooCard = results.getByRole("listitem").filter({ hasText: ZOO.name });
  await expect(zooCard.getByRole("checkbox", { name: `選擇${ZOO.name}` })).toBeChecked();
  await expect(zooCard.getByText("第 1 個")).toBeVisible();

  const added = card.getByRole("list").filter({ hasText: "新竹市東區" }).last();
  await expect(card.getByRole("heading", { name: "已加入的景點" })).toBeVisible();
  await expect(added.getByText(ZOO.name)).toBeVisible();
  const chips = page.getByRole("list", { name: "已選景點" });
  await expect(chips.getByText(ZOO.name)).toBeVisible();
  await expect(page.getByText("已選 1／5")).toBeVisible();

  const rows = page.getByRole("region", { name: "沿途天氣" }).getByRole("list").first().getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("新竹市東區");
  await expect(rows.nth(1)).toContainText("40%");
  expect(api.called("/v1/trips/spots/weather")).toHaveLength(1);

  await card.getByRole("button", { name: `移除${ZOO.name}` }).click();
  await expect(chips).toHaveCount(0);
  await expect(card.getByRole("heading", { name: "已加入的景點" })).toHaveCount(0);
  await expect(rows).toHaveCount(1);
});

test("加入其他景點：已在推薦清單的景點標出第幾頁，選擇時直接勾選那張卡片", async ({ page }) => {
  await mockApi(page);
  await page.goto("/planner");
  await searchCandidates(page);

  const card = page.getByRole("region", { name: "加入其他景點" });
  await card.getByRole("searchbox", { name: "搜尋景點名稱" }).fill("博物館");
  const results = card.getByRole("list", { name: "搜尋結果" });
  await expect(results.getByText("在推薦清單第 1 頁")).toBeVisible();
  await expect(results.getByText(/・/)).toHaveCount(0);
  await results.getByRole("checkbox", { name: `選擇${MUSEUM.name}` }).check();
  const list = page.getByRole("region", { name: "候選景點清單" });
  await expect(list.getByRole("checkbox", { name: `選擇${MUSEUM.name}` })).toBeChecked();
  await expect(results.getByText("第 1 個")).toBeVisible();
  await expect(card.getByRole("heading", { name: "已加入的景點" })).toHaveCount(0);
});

test("加入其他景點：輸入後尾端的 × 會清除文字與結果", async ({ page }) => {
  await mockApi(page);
  await page.goto("/planner");
  await searchCandidates(page);

  const card = page.getByRole("region", { name: "加入其他景點" });
  const box = card.getByRole("searchbox", { name: "搜尋景點名稱" });
  await expect(card.getByRole("button", { name: "清除搜尋文字" })).toHaveCount(0);
  await box.fill("動物園");
  await expect(card.getByRole("list", { name: "搜尋結果" })).toBeVisible();
  await card.getByRole("button", { name: "清除搜尋文字" }).click();
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(card.getByRole("list", { name: "搜尋結果" })).toHaveCount(0);
});

test("加入其他景點：找不到時請使用者到意見回饋告訴我們", async ({ page }) => {
  await mockApi(page);
  await page.goto("/planner");
  await searchCandidates(page);

  const card = page.getByRole("region", { name: "加入其他景點" });
  await card.getByRole("searchbox", { name: "搜尋景點名稱" }).fill("沒有這個");
  await expect(card.getByText("找不到這個景點")).toBeVisible();
  await expect(card.getByText("請至意見回饋告訴我們。")).toBeVisible();
  await expect(card.getByRole("link", { name: "意見回饋" })).toHaveAttribute("href", "/feedback");
});

test("加入其他景點：重新整理後仍保留自己加入的景點", async ({ page }) => {
  await mockApi(page);
  await page.goto("/planner");
  await searchCandidates(page);

  const card = page.getByRole("region", { name: "加入其他景點" });
  await card.getByRole("searchbox", { name: "搜尋景點名稱" }).fill("動物園");
  await card.getByRole("checkbox", { name: `選擇${ZOO.name}` }).check();
  await expect(page.getByText("已選 1／5")).toBeVisible();

  await page.reload();
  await expect(page.getByText("已選 1／5")).toBeVisible();
  await expect(page.getByRole("region", { name: "加入其他景點" }).getByText(ZOO.name)).toBeVisible();
});
