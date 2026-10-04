import type { DepotState, SimTime } from "./types";

export interface Voyage {
  containerId: string;
  vessel: string;
  voyage: string;
  sailsAt: SimTime;
  etaAt: SimTime;
  /** Share of the transit sailed so far, 0–1. */
  progress: number;
  /** Where the ship is now, by `routePosition`. */
  position: LonLat;
}

/** Where every sailing is bound: the weekly service ends at Sydney. */
export const DESTINATION = { port: "Sydney", country: "Australia" } as const;

/** A point on the globe as [longitude, latitude] in degrees, east and north positive. */
export type LonLat = [lon: number, lat: number];

/**
 * The weekly service's track, London Gateway → Sydney: down the Channel, through
 * the Med, Suez and the Red Sea, across the Indian Ocean, and round Cape Leeuwin
 * and Bass Strait. Ports carry a name; the rest are turning points.
 */
const WAYPOINTS: { at: LonLat; name?: string }[] = [
  { at: [1.45, 51.5], name: "London Gateway" },
  { at: [1.5, 51.0] },
  { at: [-5.5, 48.6] },
  { at: [-9.8, 43.2] },
  { at: [-5.6, 35.95], name: "Gibraltar" },
  { at: [11.5, 37.3] },
  { at: [24.0, 34.2] },
  { at: [32.3, 31.4], name: "Port Said" },
  { at: [32.55, 29.9], name: "Suez" },
  { at: [37.5, 22.0] },
  { at: [43.4, 12.6] },
  { at: [51.5, 12.3] },
  { at: [80.0, -15.0] },
  { at: [114.5, -35.6], name: "Cape Leeuwin" },
  { at: [146.4, -39.6] },
  { at: [150.2, -37.6] },
  { at: [151.25, -33.85], name: "Sydney" },
];

/** Great-circle distance between two points, in units of the Earth's radius. */
function arc([lon1, lat1]: LonLat, [lon2, lat2]: LonLat): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(h));
}

/** How far along the track (0–1, by distance sailed) each waypoint lies. */
const WAYPOINT_PROGRESS: number[] = (() => {
  const cumulative = [0];
  for (let i = 1; i < WAYPOINTS.length; i++) cumulative.push(cumulative[i - 1] + arc(WAYPOINTS[i - 1].at, WAYPOINTS[i].at));
  return cumulative.map((d) => d / cumulative[cumulative.length - 1]);
})();

/** Every turning point of the track, for drawing it. */
export const ROUTE: LonLat[] = WAYPOINTS.map((w) => w.at);

/** The named ports along the track, and how far along it each lies. */
export const ROUTE_PORTS: { name: string; at: LonLat; progress: number }[] = WAYPOINTS.flatMap((w, i) =>
  w.name ? [{ name: w.name, at: w.at, progress: WAYPOINT_PROGRESS[i] }] : [],
);

/** Where a ship is once it has sailed `progress` (0–1) of the transit; before or past it, at either end. */
export function routePosition(progress: number): LonLat {
  const t = Math.min(Math.max(progress, 0), 1);
  const i = WAYPOINT_PROGRESS.findIndex((p) => p >= t);
  if (i <= 0) return WAYPOINTS[0].at;
  const [from, to] = [WAYPOINT_PROGRESS[i - 1], WAYPOINT_PROGRESS[i]];
  const share = (t - from) / (to - from);
  const [a, b] = [WAYPOINTS[i - 1].at, WAYPOINTS[i].at];
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
}

/** Sailed containers still at sea, nearest arrival first (Sea tracking). */
export function onTheWater(state: DepotState): Voyage[] {
  return state.containers
    .filter((c) => c.status === "sailed")
    .map((c): Voyage => {
      const sailing = state.sailings.find((s) => s.id === c.sailingId)!;
      const progress = (state.simTime - sailing.sailsAt) / (sailing.etaAt - sailing.sailsAt);
      return {
        containerId: c.id,
        vessel: sailing.vessel,
        voyage: sailing.voyage,
        sailsAt: sailing.sailsAt,
        etaAt: sailing.etaAt,
        progress,
        position: routePosition(progress),
      };
    })
    .filter((v) => v.progress >= 0 && v.progress < 1)
    .sort((a, b) => a.etaAt - b.etaAt);
}

/** How many ships Sea tracking follows, so the map and the river stay readable. */
export const SHIPS_TRACKED = 3;

/** The ships Sea tracking follows: the latest sailings still at sea, nearest arrival first. */
export function trackedShips(state: DepotState): Voyage[] {
  const voyages = onTheWater(state);
  return voyages.slice(Math.max(voyages.length - SHIPS_TRACKED, 0));
}
