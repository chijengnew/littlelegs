import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mockApi";

async function captureReports(page: Page) {
  const reports: string[] = [];
  await page.route("https://sentry.invalid/**", async (route) => {
    reports.push(route.request().postData() ?? "");
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  return reports;
}

test("錯誤回報只送錯誤與頁面路徑，不含網址參數、Email、Token、座標或瀏覽資料", async ({ page }) => {
  await mockApi(page);
  const reports = await captureReports(page);
  await page.goto("/planner?oobCode=secret-code");
  await page.waitForLoadState("networkidle");
  expect(reports).toHaveLength(0);

  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("合成錯誤 parent@example.com 25.0478123 eyJhbGci.eyJzdWIi.c2ln https://a.test/x?key=secret-code");
    }, 0);
  });
  await expect.poll(() => reports.length).toBe(1);
  const report = reports[0];
  expect(report).toContain("合成錯誤 [email] [number] [token] https://a.test/x?[query]");
  expect(report).toMatch(/"request":\{"url":"http:\/\/localhost:\d+\/planner"\}/);
  for (const text of ["secret-code", "parent@example.com", "25.0478123", "eyJ", "User-Agent", "breadcrumbs", "ip_address"]) {
    expect(report).not.toContain(text);
  }
});
