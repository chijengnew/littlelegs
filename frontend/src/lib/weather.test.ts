import { describe, expect, test } from "vitest";
import type { Schemas } from "./api/client";
import { CONDITION_TYPES, conditionGroup, mainCondition, tripMax, tripParts, tripTips, type TipRow } from "./weather";
import zh from "../../messages/zh-TW.json";

const weather = (parts: Schemas["WeatherPartOut"][]): Schemas["WeatherOut"] => ({
  status: "not_triggered",
  max_precipitation_percent: 30,
  threshold_percent: 60,
  location: "start",
  note: null,
  explanation: "",
  source: "google",
  uncovered: [],
  rain_filter: false,
  areas: [],
  parts,
});

const day = { label: "日間", start: "2026-11-13T07:00:00+08:00", end: "2026-11-13T19:00:00+08:00", percent: 30, type: "RAIN" };
const night = { label: "夜間", start: "2026-11-13T19:00:00+08:00", end: "2026-11-14T07:00:00+08:00", percent: 70, type: "RAIN" };

describe("tripParts", () => {
  test("只留下和出遊時間重疊的時段，並裁成實際出遊的起訖時間", () => {
    expect(tripParts(weather([night, day]), "2026-11-13", "09:00", "17:00")).toEqual([
      { label: "日間", from: "09:00", to: "17:00", percent: 30 },
    ]);
  });

  test("回程晚於 19:00 時，日間和夜間依時間先後列出", () => {
    expect(tripParts(weather([night, day]), "2026-11-13", "10:00", "21:30")).toEqual([
      { label: "日間", from: "10:00", to: "19:00", percent: 30 },
      { label: "夜間", from: "19:00", to: "21:30", percent: 70 },
    ]);
  });

  test("沒有時間的時段略過，沒有預報數字時保留為 null", () => {
    const blank = { ...day, percent: null };
    expect(tripParts(weather([{ ...night, start: null }, blank]), "2026-11-13", "09:00", "17:00")).toEqual([
      { label: "日間", from: "09:00", to: "17:00", percent: null },
    ]);
  });
});

describe("tripMax", () => {
  test("只取出遊時段內的最高降水機率；完全沒有數字時回傳 null", () => {
    expect(tripMax({ parts: [night, day] }, "2026-11-13", "09:00", "17:00")).toBe(30);
    expect(tripMax({ parts: [night, day] }, "2026-11-13", "10:00", "21:30")).toBe(70);
    expect(tripMax({ parts: [{ ...day, percent: null }] }, "2026-11-13", "09:00", "17:00")).toBeNull();
  });
});

type Area = Schemas["WeatherAreaOut"];
const area = (over: Partial<Area> = {}): Area => ({
  label: "臺北市中正區",
  roles: [],
  status: "not_triggered",
  max_precipitation_percent: 30,
  parts: [day, night],
  uncovered: [],
  note: null,
  ...over,
});
const row = (name: string, over: Partial<Area> = {}, end = false): TipRow => ({ name, area: area(over), end });

describe("天氣類型", () => {
  test("Google 的 40 種天氣類型都分到 5 組圖示，也都有中文說明", () => {
    expect(CONDITION_TYPES).toHaveLength(40);
    expect(new Set(CONDITION_TYPES.map(conditionGroup))).toEqual(new Set(["sun", "partly", "cloudy", "rain", "storm"]));
    for (const type of CONDITION_TYPES) expect(zh.weather.conditions).toHaveProperty(type);
    expect(conditionGroup("PARTLY_CLOUDY")).toBe("partly");
    expect(conditionGroup("HAIL")).toBe("storm");
    expect(conditionGroup("LIGHT_SNOW")).toBe("rain");
    expect(conditionGroup("TYPE_UNSPECIFIED")).toBeNull();
    expect(conditionGroup(null)).toBeNull();
  });

  test("用和出遊時間重疊最久的時段決定天氣類型", () => {
    const a = area({ parts: [{ ...day, condition: "CLOUDY" }, { ...night, condition: "RAIN" }] });
    expect(mainCondition(a, "2026-11-13", "09:00", "17:00")).toBe("CLOUDY");
    expect(mainCondition(a, "2026-11-13", "16:00", "23:30")).toBe("RAIN");
    expect(mainCondition(area({ parts: [day, night] }), "2026-11-13", "09:00", "17:00")).toBeNull();
  });
});

describe("出門提醒", () => {
  const D = ["2026-11-13", "09:00", "17:00"] as const;

  test("沒有符合的條件就不顯示", () => {
    expect(tripTips([row("起點", { feels_max: 26, feels_min: 18 })], ...D)).toEqual([]);
  });

  test("只有部分區域符合時加上區名，全部符合時不加", () => {
    const hot = { parts: [{ ...day, uv_index: 7, thunder_percent: 40 }, night] };
    expect(tripTips([row("起點", hot), row("新竹市東區")], ...D)).toEqual([
      { code: "thunder", where: ["起點"] },
      { code: "uv", where: ["起點"] },
    ]);
    expect(tripTips([row("起點", hot), row("終點", hot, true)], ...D)).toEqual([
      { code: "thunder", where: null },
      { code: "uv", where: null },
    ]);
  });

  test("體感溫度取最極端的區域；日落早於回程才提醒；最多 3 條，依雷雨、炎熱、寒冷、紫外線、日落排序", () => {
    const rows = [
      row("起點", { feels_max: 33, feels_min: 14, parts: [{ ...day, uv_index: 8 }, night] }),
      row("終點", { feels_max: 30, feels_min: 12, sunset: "2026-11-13T17:05:00+08:00" }, true),
    ];
    expect(tripTips(rows, "2026-11-13", "09:00", "18:00", 5)).toEqual([
      { code: "hot", degrees: 33 },
      { code: "cold", degrees: 12 },
      { code: "uv", where: ["起點"] },
      { code: "sunset", time: "17:05" },
    ]);
    expect(tripTips(rows, "2026-11-13", "09:00", "17:00", 5).some((t) => t.code === "sunset")).toBe(false);
    expect(tripTips(rows, "2026-11-13", "09:00", "18:00")).toHaveLength(3);
  });
});
