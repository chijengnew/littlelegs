import { describe, expect, test } from "vitest";
import { endpointTarget, navigationUrl, placeTarget, planLegUrl, routeUrl, savedLegs, type NavTarget } from "./mapsUrl";

const params = (url: string | null) => new URL(url ?? "").searchParams;
const target = (query: string, placeId: string | null = null): NavTarget => ({ query, placeId });

describe("目的地", () => {
  test("本專案地點：有可靠 Place ID 時用名稱＋ID", () => {
    expect(placeTarget({ name: "動物園", address: "臺北市", google_place_id: "ChIJa" })).toEqual(target("動物園", "ChIJa"));
  });

  test("本專案地點：沒有可靠 ID 時改用名稱＋地址，不猜 ID", () => {
    expect(placeTarget({ name: "某飯店", address: "臺南市中西區", google_place_id: null })).toEqual(target("某飯店 臺南市中西區"));
    expect(placeTarget({ name: "某飯店" })).toEqual(target("某飯店"));
  });

  test("已下架或沒有名稱的地點不提供導航", () => {
    expect(placeTarget({ name: "舊景點", google_place_id: "ChIJa", removed: true })).toBeNull();
    expect(placeTarget({ name: null })).toBeNull();
    expect(placeTarget(undefined)).toBeNull();
  });

  test("Google 地點選取：Place ID 搭配目的地文字，沒有標籤時用預設文字", () => {
    expect(endpointTarget({ type: "google_place", google_place_id: "ChIJh", label: "家" }, "目的地")).toEqual(target("家", "ChIJh"));
    expect(endpointTarget({ type: "google_place", google_place_id: "ChIJh" }, "目的地")).toEqual(target("目的地", "ChIJh"));
    expect(endpointTarget({ type: "google_place" }, "目的地")).toBeNull();
  });

  test("裝置座標：latitude,longitude", () => {
    expect(endpointTarget({ type: "device_coordinate", coordinate: { lat: 25.033, lng: 121.5654 } }, "目的地")).toEqual(target("25.033,121.5654"));
    expect(endpointTarget({ type: "device_coordinate" }, "目的地")).toBeNull();
  });
});

describe("導航連結", () => {
  test("開車、導航模式，起點與目的地都帶名稱與 Place ID", () => {
    const url = navigationUrl(target("臺北市立動物園", "ChIJa"), target("台北101", "ChIJo"));
    expect(url.startsWith("https://www.google.com/maps/dir/?")).toBe(true);
    const q = params(url);
    expect(q.get("api")).toBe("1");
    expect([q.get("origin"), q.get("origin_place_id")]).toEqual(["台北101", "ChIJo"]);
    expect([q.get("destination"), q.get("destination_place_id")]).toEqual(["臺北市立動物園", "ChIJa"]);
    expect(q.get("travelmode")).toBe("driving");
    expect(q.get("dir_action")).toBe("navigate");
  });

  test("沒有 Place ID 時只帶文字", () => {
    const q = params(navigationUrl(target("某飯店 臺南市"), target("25.033,121.5654")));
    expect(q.get("origin")).toBe("25.033,121.5654");
    expect(q.has("origin_place_id")).toBe(false);
    expect(q.has("destination_place_id")).toBe(false);
  });

  test("時間軸各段從該段的起點到該段的終點", () => {
    const plan = {
      start: { type: "google_place" as const, google_place_id: "ChIJh", label: "家" },
      end: { type: "device_coordinate" as const, coordinate: { lat: 25, lng: 121 } },
      stops: [{ place_id: "p1", name: "動物園", google_place_id: "ChIJa", stay_minutes: 60, stay_source: "user" as const, estimated: false, hours: null, removed: false }],
    };
    const leg = (from: string | null, to: string | null) => planLegUrl(plan, from, to, (ref) => ref);
    const first = params(leg("start", "p1"));
    expect([first.get("origin"), first.get("origin_place_id")]).toEqual(["家", "ChIJh"]);
    expect([first.get("destination"), first.get("destination_place_id")]).toEqual(["動物園", "ChIJa"]);
    const last = params(leg("p1", "end"));
    expect([last.get("origin"), last.get("origin_place_id")]).toEqual(["動物園", "ChIJa"]);
    expect(last.get("destination")).toBe("25,121");
    expect(leg("start", "?")).toBeNull();
    expect(leg("?", "p1")).toBeNull();
    expect(leg("start", null)).toBeNull();
  });
});

describe("歷史與收藏的逐段導航", () => {
  const start_endpoint = { type: "google_place" as const, google_place_id: "ChIJo", label: "台北101" };
  const end_endpoint = { type: "device_coordinate" as const, coordinate: { lat: 25, lng: 121 } };
  const stop = (place_id: string, removed = false) => ({ place_id, name: place_id, google_place_id: `ChIJ${place_id}`, removed });
  const names = { start: "台北101", end: "目前位置" };
  const routes = (legs: ReturnType<typeof savedLegs>) => legs.map((x) => [x.from, x.to, params(x.url).get("origin"), params(x.url).get("destination")]);

  test("每段都從上一站出發，最後一段到終點", () => {
    expect(routes(savedLegs({ start_endpoint, end_endpoint, stops: [stop("A"), stop("B")] }, names))).toEqual([
      ["台北101", "A", "台北101", "A"],
      ["A", "B", "A", "B"],
      ["B", "目前位置", "B", "25,121"],
    ]);
  });

  test("已下架的景點略過，下一段從前一個還在的地點出發", () => {
    expect(routes(savedLegs({ start_endpoint, end_endpoint, stops: [stop("A"), stop("B", true), stop("C")] }, names)).map((x) => x.slice(0, 2)))
      .toEqual([["台北101", "A"], ["A", "C"], ["C", "目前位置"]]);
  });

  test("起點或終點已不存在時，不提供那一段", () => {
    expect(routes(savedLegs({ start_endpoint: null, end_endpoint: null, stops: [stop("A"), stop("B")] }, names)).map((x) => x.slice(0, 2)))
      .toEqual([["A", "B"]]);
  });
});

describe("全程路線", () => {
  const start = target("台北101", "ChIJo");
  const stops = [target("A", "ChIJa"), target("B", "ChIJb"), target("C", "ChIJc")];

  test("中途點與 Place ID 依序對應，只是路線預覽", () => {
    const q = params(routeUrl(start, stops, target("家", "ChIJh")));
    expect([q.get("origin"), q.get("origin_place_id")]).toEqual(["台北101", "ChIJo"]);
    expect(q.get("waypoints")).toBe("A|B|C");
    expect(q.get("waypoint_place_ids")).toBe("ChIJa|ChIJb|ChIJc");
    expect(q.get("destination_place_id")).toBe("ChIJh");
    expect(q.has("dir_action")).toBe(false);
  });

  test("有任一站沒有 ID 時，全部不帶 waypoint_place_ids", () => {
    expect(params(routeUrl(start, [target("A", "ChIJa"), target("B")], target("家"))).has("waypoint_place_ids")).toBe(false);
  });

  test("超過 3 個中途點、任一站不可導航、沒有起點或沒有終點時不提供", () => {
    expect(routeUrl(start, [...stops, target("D", "ChIJd")], target("家"))).toBeNull();
    expect(routeUrl(start, [stops[0], null], target("家"))).toBeNull();
    expect(routeUrl(start, stops, null)).toBeNull();
    expect(routeUrl(null, stops, target("家"))).toBeNull();
    expect(routeUrl(start, [], target("家"))).toBeNull();
  });
});
