import type { Schemas } from "./api/client";
import { fromMinutes, toMinutes } from "./time";

export type TripPart = { label: string; from: string; to: string; percent: number | null };

function minutesOf(iso: string | null, tripDate: string): number | null {
  const m = iso ? /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(iso) : null;
  if (!m) return null;
  const day = m[1] === tripDate ? 0 : m[1] > tripDate ? 1440 : -1440;
  return day + Number(m[2]) * 60 + Number(m[3]);
}

export function tripParts(
  weather: { parts: Schemas["WeatherPartOut"][] },
  tripDate: string,
  depart: string,
  arrive: string,
): TripPart[] {
  const w0 = toMinutes(depart);
  const w1 = toMinutes(arrive);
  const out: { label: string; from: number; to: number; percent: number | null }[] = [];
  for (const p of weather.parts) {
    const a = minutesOf(p.start, tripDate);
    const b = minutesOf(p.end, tripDate);
    if (a === null || b === null) continue;
    const from = Math.max(a, w0);
    const to = Math.min(b, w1);
    if (to > from) out.push({ label: p.label, from, to, percent: p.percent });
  }
  return out
    .sort((x, y) => x.from - y.from)
    .map((p) => ({ label: p.label, from: fromMinutes(p.from), to: fromMinutes(p.to), percent: p.percent }));
}

export function tripMax(
  area: { parts: Schemas["WeatherPartOut"][] },
  tripDate: string,
  depart: string,
  arrive: string,
): number | null {
  const values = tripParts(area, tripDate, depart, arrive)
    .map((p) => p.percent)
    .filter((x): x is number => x !== null);
  return values.length ? Math.max(...values) : null;
}

export type WeatherGroup = "sun" | "partly" | "cloudy" | "rain" | "storm";
type Area = Schemas["WeatherAreaOut"];
type Part = Schemas["WeatherPartOut"];

const GROUPS: Record<WeatherGroup, readonly string[]> = {
  sun: ["CLEAR", "MOSTLY_CLEAR"],
  partly: ["PARTLY_CLOUDY"],
  cloudy: ["MOSTLY_CLOUDY", "CLOUDY", "WINDY"],
  rain: [
    "WIND_AND_RAIN", "LIGHT_RAIN_SHOWERS", "CHANCE_OF_SHOWERS", "SCATTERED_SHOWERS", "RAIN_SHOWERS",
    "HEAVY_RAIN_SHOWERS", "LIGHT_TO_MODERATE_RAIN", "MODERATE_TO_HEAVY_RAIN", "RAIN", "LIGHT_RAIN", "HEAVY_RAIN",
    "RAIN_PERIODICALLY_HEAVY", "LIGHT_SNOW_SHOWERS", "CHANCE_OF_SNOW_SHOWERS", "SCATTERED_SNOW_SHOWERS",
    "SNOW_SHOWERS", "HEAVY_SNOW_SHOWERS", "LIGHT_TO_MODERATE_SNOW", "MODERATE_TO_HEAVY_SNOW", "SNOW", "LIGHT_SNOW",
    "HEAVY_SNOW", "SNOWSTORM", "SNOW_PERIODICALLY_HEAVY", "HEAVY_SNOW_STORM", "BLOWING_SNOW", "RAIN_AND_SNOW",
  ],
  storm: [
    "THUNDERSTORM", "THUNDERSHOWER", "LIGHT_THUNDERSTORM_RAIN", "SCATTERED_THUNDERSTORMS", "HEAVY_THUNDERSTORM",
    "HAIL", "HAIL_SHOWERS",
  ],
};

const GROUP_OF = new Map<string, WeatherGroup>(
  (Object.keys(GROUPS) as WeatherGroup[]).flatMap((g) => GROUPS[g].map((type) => [type, g] as const)),
);

export const CONDITION_TYPES: readonly string[] = [...GROUP_OF.keys()];

export function conditionGroup(type: string | null | undefined): WeatherGroup | null {
  return (type && GROUP_OF.get(type)) || null;
}

function overlap(p: Part, tripDate: string, depart: string, arrive: string): number {
  const a = minutesOf(p.start, tripDate);
  const b = minutesOf(p.end, tripDate);
  if (a === null || b === null) return 0;
  return Math.max(0, Math.min(b, toMinutes(arrive)) - Math.max(a, toMinutes(depart)));
}

export function mainCondition(area: Area, tripDate: string, depart: string, arrive: string): string | null {
  let best: { type: string; minutes: number } | null = null;
  for (const p of area.parts) {
    const minutes = overlap(p, tripDate, depart, arrive);
    if (!p.condition || !GROUP_OF.has(p.condition) || minutes <= 0) continue;
    if (!best || minutes > best.minutes) best = { type: p.condition, minutes };
  }
  return best?.type ?? null;
}

function windowMax(area: Area, pick: (p: Part) => number | null | undefined, tripDate: string, depart: string, arrive: string) {
  const values = area.parts
    .filter((p) => overlap(p, tripDate, depart, arrive) > 0)
    .map(pick)
    .filter((x): x is number => typeof x === "number");
  return values.length ? Math.max(...values) : null;
}

export const TIP_LIMITS = { thunder: 30, hot: 32, cold: 15, uv: 6 } as const;

export type TipRow = { name: string; area: Area; end: boolean };
export type Tip =
  | { code: "thunder" | "uv"; where: string[] | null }
  | { code: "hot" | "cold"; degrees: number }
  | { code: "sunset"; time: string };

function hhmm(iso: string | null | undefined): string | null {
  const m = iso ? /T(\d{2}):(\d{2})/.exec(iso) : null;
  return m ? `${m[1]}:${m[2]}` : null;
}

export function tripTips(rows: readonly TipRow[], tripDate: string, depart: string, arrive: string, max = 3): Tip[] {
  if (!rows.length) return [];
  const where = (hit: TipRow[]) => (hit.length === rows.length ? null : hit.map((r) => r.name));
  const tips: Tip[] = [];
  const thunder = rows.filter((r) => (windowMax(r.area, (p) => p.thunder_percent, tripDate, depart, arrive) ?? 0) >= TIP_LIMITS.thunder);
  if (thunder.length) tips.push({ code: "thunder", where: where(thunder) });
  const hot = Math.max(...rows.map((r) => r.area.feels_max ?? -Infinity));
  if (hot >= TIP_LIMITS.hot) tips.push({ code: "hot", degrees: hot });
  const cold = Math.min(...rows.map((r) => r.area.feels_min ?? Infinity));
  if (cold <= TIP_LIMITS.cold) tips.push({ code: "cold", degrees: cold });
  const uv = rows.filter((r) => (windowMax(r.area, (p) => p.uv_index, tripDate, depart, arrive) ?? 0) >= TIP_LIMITS.uv);
  if (uv.length) tips.push({ code: "uv", where: where(uv) });
  const endRow = rows.find((r) => r.end);
  const sunset = hhmm(endRow?.area.sunset);
  if (sunset && toMinutes(sunset) < toMinutes(arrive) && toMinutes(sunset) > toMinutes(depart)) {
    tips.push({ code: "sunset", time: sunset });
  }
  return tips.slice(0, max);
}
