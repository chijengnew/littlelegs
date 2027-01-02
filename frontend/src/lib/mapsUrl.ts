import type { PlanResponse, Schemas } from "./api/client";

const DIRECTIONS = "https://www.google.com/maps/dir/";
export const MAX_ROUTE_WAYPOINTS = 3;

export type NavTarget = { query: string; placeId: string | null };

type PlaceLike = {
  name?: string | null;
  address?: string | null;
  google_place_id?: string | null;
  removed?: boolean | null;
};

export function placeTarget(p: PlaceLike | null | undefined): NavTarget | null {
  const name = p?.name?.trim();
  if (!p || p.removed || !name) return null;
  if (p.google_place_id) return { query: name, placeId: p.google_place_id };
  const address = p.address?.trim();
  return { query: address ? `${name} ${address}` : name, placeId: null };
}

export function endpointTarget(ep: Schemas["EndpointOut"] | null | undefined, fallbackLabel: string): NavTarget | null {
  if (!ep) return null;
  if (ep.type === "place_ref") return placeTarget(ep);
  if (ep.type === "google_place") {
    return ep.google_place_id ? { query: ep.label || fallbackLabel, placeId: ep.google_place_id } : null;
  }
  return ep.coordinate ? { query: `${ep.coordinate.lat},${ep.coordinate.lng}`, placeId: null } : null;
}

function directions(destination: NavTarget, origin: NavTarget): URLSearchParams {
  const q = new URLSearchParams({ api: "1", origin: origin.query, destination: destination.query, travelmode: "driving" });
  if (origin.placeId) q.set("origin_place_id", origin.placeId);
  if (destination.placeId) q.set("destination_place_id", destination.placeId);
  return q;
}

export function navigationUrl(destination: NavTarget, origin: NavTarget): string {
  const q = directions(destination, origin);
  q.set("dir_action", "navigate");
  return `${DIRECTIONS}?${q}`;
}

export function routeUrl(start: NavTarget | null, stops: (NavTarget | null)[], end: NavTarget | null): string | null {
  if (!start || !end || stops.length === 0 || stops.length > MAX_ROUTE_WAYPOINTS) return null;
  const known = stops.filter((x): x is NavTarget => x !== null);
  if (known.length !== stops.length) return null;
  const q = directions(end, start);
  q.set("waypoints", known.map((x) => x.query.replaceAll("|", " ")).join("|"));
  if (known.every((x) => x.placeId)) q.set("waypoint_place_ids", known.map((x) => x.placeId).join("|"));
  return `${DIRECTIONS}?${q}`;
}

export function planLegUrl(
  plan: Pick<PlanResponse, "start" | "end" | "stops">,
  from: string | null | undefined,
  to: string | null | undefined,
  nameOf: (ref: string) => string,
): string | null {
  const target = (ref: string | null | undefined) =>
    ref === "start" || ref === "end"
      ? endpointTarget(plan[ref], nameOf(ref))
      : placeTarget(plan.stops.find((x) => x.place_id === ref));
  const origin = target(from);
  const destination = target(to);
  return origin && destination ? navigationUrl(destination, origin) : null;
}

type SavedStop = PlaceLike & { place_id: string };
export type SavedLeg = { key: string; from: string; to: string; url: string };

export function savedLegs(
  item: {
    start_endpoint?: Schemas["EndpointOut"] | null;
    end_endpoint?: Schemas["EndpointOut"] | null;
    stops?: readonly SavedStop[] | null;
  },
  names: { start: string; end: string },
): SavedLeg[] {
  const places = [
    { key: "start", name: names.start, target: endpointTarget(item.start_endpoint, names.start) },
    ...(item.stops ?? [])
      .map((x) => ({ key: x.place_id, name: x.name ?? "", target: placeTarget(x) }))
      .filter((x) => x.target),
    { key: "end", name: names.end, target: endpointTarget(item.end_endpoint, names.end) },
  ];
  return places.slice(1).flatMap((to, i) => {
    const from = places[i];
    return from.target && to.target ? [{ key: to.key, from: from.name, to: to.name, url: navigationUrl(to.target, from.target) }] : [];
  });
}
