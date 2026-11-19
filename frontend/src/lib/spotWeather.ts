import { useEffect, useState } from "react";
import { api, type Candidate, type CandidateResponse, type Schemas } from "./api/client";
import { areaOf } from "./candidates";
import { toConditions, type FormState } from "./form";

type Area = Schemas["WeatherAreaOut"];
type Stop = { place_id: string };
type Known = Record<string, Area | null>;
type Cands = Pick<CandidateResponse, "candidates" | "weather"> | null;

function searchArea(c: Candidate | undefined, base: readonly Area[]): Area | null {
  const i = c?.weather_area;
  if (!c || i == null || !base[i]) return null;
  const district = areaOf(c.address);
  return district && district !== base[i].label ? null : base[i];
}

export function missingAreas(cands: Cands, selection: readonly Stop[], known: Known): string[] {
  const base = cands?.weather?.areas ?? [];
  if (!cands || !base.length) return [];
  const byId = new Map(cands.candidates.map((c) => [c.place_id, c]));
  return selection.map((x) => x.place_id).filter((id) => !searchArea(byId.get(id), base) && !(id in known));
}

export function routeAreas(cands: Cands, selection: readonly Stop[], known: Known): Area[] {
  const base = cands?.weather?.areas ?? [];
  if (!cands || !base.length) return [];
  const byId = new Map(cands.candidates.map((c) => [c.place_id, c]));
  const out: Area[] = [];
  const seen = new Set<Area>();
  const labels = new Set<string>();
  const push = (a: Area | null | undefined) => {
    if (!a || seen.has(a) || (a.label && labels.has(a.label))) return;
    seen.add(a);
    if (a.label) labels.add(a.label);
    out.push(a);
  };
  push(base.find((a) => a.roles.includes("start")));
  push(base.find((a) => a.roles.includes("end")));
  for (const x of selection) push(searchArea(byId.get(x.place_id), base) ?? known[x.place_id]);
  return out;
}

export function useSpotWeather(
  cands: (Cands & { query_id: string }) | null,
  selection: readonly Stop[],
  form: FormState | null,
): Known {
  const [cache, setCache] = useState<{ key: string | null; areas: Known }>({ key: null, areas: {} });
  const key = cands?.query_id ?? null;
  const known = cache.key === key ? cache.areas : {};
  const need = missingAreas(cands, selection, known).join(",");

  useEffect(() => {
    if (!need || !form || !key) return;
    let active = true;
    const ids = need.split(",");
    const save = (resp?: Schemas["SpotWeatherResponse"]) =>
      setCache((prev) => {
        const next = { ...(prev.key === key ? prev.areas : {}) };
        for (const id of ids) {
          const i = resp?.place_areas[id];
          next[id] = i == null ? null : (resp?.areas[i] ?? null);
        }
        return { key, areas: next };
      });
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.POST("/v1/trips/spots/weather", {
          body: { conditions: toConditions(form), place_ids: ids },
        });
        if (active) save(data);
      } catch {
        if (active) save();
      }
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [need, key, form]);

  return known;
}
