import { describe, expect, test } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { maskText, scrubEvent, sentryDsn, sentryOptions } from "./errorReporting";

const ID = "0190a000-0000-7000-8000-000000000002";

describe("錯誤回報的遮蔽", () => {
  test("文字中的 Token、Email、網址參數、精確座標與編號都遮蔽", () => {
    expect(maskText("Bearer abc eyJhbGci.eyJzdWIi.c2ln")).toBe("[token] [token]");
    expect(maskText("parent@example.com 25.0478123,121.5170")).toBe("[email] [number],[number]");
    expect(maskText(`https://a.test/auth/action?mode=verifyEmail&oobCode=abc 與 /account/histories/${ID}`)).toBe(
      "https://a.test/auth/action?[query] 與 /account/histories/[id]",
    );
    expect(maskText("Cannot read 2 items after 1.5 s")).toBe("Cannot read 2 items after 1.5 s");
  });

  test("事件只留頁面路徑與錯誤，不含使用者、操作紀錄、標頭與附加資料", () => {
    const event = scrubEvent({
      type: undefined,
      user: { ip_address: "203.0.113.7", email: "parent@example.com" },
      breadcrumbs: [{ message: "click 小安" }],
      extra: { ages: [4, 7] },
      request: { url: "https://a.test/auth/action?oobCode=abc#x", headers: { Referer: "https://a.test/?q=1" }, cookies: { a: "b" } },
      transaction: `/account/favorites/${ID}`,
      message: "failed for parent@example.com",
      exception: { values: [{ type: "Error", value: "at 25.0478123" }] },
    } as ErrorEvent);
    expect(event).toEqual({
      type: undefined,
      request: { url: "https://a.test/auth/action" },
      transaction: "/account/favorites/[id]",
      message: "failed for [email]",
      exception: { values: [{ type: "Error", value: "at [number]" }] },
    });
  });

  test("不蒐集個人資料、操作紀錄與工作階段，未設定 DSN 時停用", () => {
    const o = sentryOptions("https://public@sentry.invalid/1");
    expect(o.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false });
    expect(o.maxBreadcrumbs).toBe(0);
    expect("tracesSampleRate" in o).toBe(false);
    const names = ["Breadcrumbs", "BrowserSession", "CultureContext", "GlobalHandlers"].map((name) => ({ name }));
    expect(o.integrations(names as never).map((i) => i.name)).toEqual(["GlobalHandlers"]);
    expect(sentryDsn).toBeUndefined();
  });
});
