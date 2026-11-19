import { describe, expect, test } from "vitest";
import type { Candidate, Schemas } from "./api/client";
import { missingAreas, routeAreas } from "./spotWeather";

type Area = Schemas["WeatherAreaOut"];
const area = (label: string | null, roles: Area["roles"] = []): Area => ({
  label,
  roles,
  status: "not_triggered",
  max_precipitation_percent: 10,
  parts: [],
  uncovered: [],
  note: null,
});

const start = area("臺北市信義區", ["start"]);
const end = area("臺中市北區", ["end"]);
const mid = area("新竹市東區");
const cand = (place_id: string, weather_area: number | null, address: string | null = null) =>
  ({ place_id, weather_area, address }) as Candidate;
const cands = {
  weather: { areas: [start, end, mid] } as Schemas["WeatherOut"],
  candidates: [
    cand("near", 0, "臺北市信義區松壽路1號"),
    cand("mid", 2),
    cand("far", null),
    cand("other", 0, "臺北市大安區復興南路1號"),
  ],
};
const pick = (...ids: string[]) => ids.map((place_id) => ({ place_id }));

describe("沿途天氣要列哪幾區", () => {
  test("沒選景點時只有起點和終點", () => {
    expect(routeAreas(cands, [], {})).toEqual([start, end]);
  });

  test("選了景點就加上它所在的區，同一區只列一次", () => {
    expect(routeAreas(cands, pick("mid", "near"), {})).toEqual([start, end, mid]);
  });

  test("離所在區太遠、行政區不同或自己加入的景點，要另外查它自己的天氣", () => {
    expect(missingAreas(cands, pick("near", "mid", "far", "other", "custom"), {})).toEqual(["far", "other", "custom"]);
    const known = { far: area("苗栗縣竹南鎮"), other: area("臺北市大安區"), custom: null };
    expect(missingAreas(cands, pick("far", "other", "custom"), known)).toEqual([]);
    expect(routeAreas(cands, pick("far", "other", "custom"), known).map((a) => a.label)).toEqual([
      "臺北市信義區",
      "臺中市北區",
      "苗栗縣竹南鎮",
      "臺北市大安區",
    ]);
  });

  test("沒有天氣資料時不列也不查", () => {
    const none = { ...cands, weather: null };
    expect(routeAreas(none, pick("far"), {})).toEqual([]);
    expect(missingAreas(none, pick("far"), {})).toEqual([]);
  });
});
