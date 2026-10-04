import type { Preset } from "@/store/depot-store";
import { CONTAINER, CONTAINER_SPOTS, slotPosition, type Vec3 } from "./layout";

export interface View {
  position: Vec3;
  target: Vec3;
}

/** How near and far the camera may get from what it looks at (metres). */
export const CAMERA_DISTANCE = { min: 8, max: 170 };

/** Where each sidebar preset puts the camera (PRD §5). */
const VIEWS: Record<Preset, View> = {
  /** The whole campus: depot, yard, container bay and the road. */
  overview: { position: [118, 96, 114], target: [42, 0, 33] },
  /** Into the cut-away depot, over racks A–J. */
  warehouse: { position: [52, 36, 56], target: [20, 0, 14] },
  /** The loading docks and truck parking. */
  yard: { position: [90, 46, 64], target: [55, 0, 14] },
  /** Close on the four containers in the bay, framed to the right of the Load Planner card. */
  "load-planner": { position: [70, 34, 72], target: [53, 1, 33] },
  /** Over the road onto the river at the London end, where the latest sailings head out towards Sydney. */
  sea: { position: [32, 62, 160], target: [26, -1, 78] },
};

export const OVERVIEW_VIEW = VIEWS.overview;

/** The camera view for `preset`. */
export const viewFor = (preset: Preset): View => VIEWS[preset];

const LOG_RANGE = Math.log(CAMERA_DISTANCE.min / CAMERA_DISTANCE.max);

/** Camera distance for a zoom level: 0 is the farthest, 1 the closest, on a log scale. */
export const zoomToDistance = (zoom: number) => CAMERA_DISTANCE.max * Math.exp(zoom * LOG_RANGE);

/** The zoom level (0–1) that puts the camera `distance` away. */
export const distanceToZoom = (distance: number) =>
  Math.min(1, Math.max(0, Math.log(distance / CAMERA_DISTANCE.max) / LOG_RANGE));

/** Something search flies the camera to: a job's vaults in the racks, or a container on its spot in the bay. */
export type Focus = { kind: "vaults"; slotIds: string[] } | { kind: "container"; spot: number };

/** The closest a focus flight comes, so a single vault still shows its rack around it. */
const FOCUS_MIN_DISTANCE = 22;
/**
 * Everything in focus stays within this angle of the centre of the shot. The
 * camera's vertical half-FOV is 17.5°; the margin keeps it clear of the HUD cards.
 */
const FOCUS_HALF_ANGLE = (9 * Math.PI) / 180;

/** Looks at the middle of `points` from the same side as `preset`'s view, near enough to fill the shot with them. */
function frame(points: Vec3[], preset: View): View {
  const lo = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])));
  const target = lo.map((l, i) => (l + hi[i]) / 2) as Vec3;
  const radius = Math.max(...points.map((p) => Math.hypot(p[0] - target[0], p[1] - target[1], p[2] - target[2])));
  const distance = Math.min(
    CAMERA_DISTANCE.max,
    Math.max(FOCUS_MIN_DISTANCE, radius / Math.tan(FOCUS_HALF_ANGLE)),
  );
  const from = preset.position.map((p, i) => p - preset.target[i]);
  const scale = distance / Math.hypot(...from);
  return { target, position: target.map((t, i) => t + from[i] * scale) as Vec3 };
}

/** Where the camera goes to show a search result (PRD §5, top bar search). */
export function focusView(focus: Focus): View {
  if (focus.kind === "vaults") return frame(focus.slotIds.map(slotPosition), VIEWS.warehouse);
  const [x, z] = CONTAINER_SPOTS[focus.spot];
  const halfLength = CONTAINER.length / 2;
  return frame(
    [
      [x - halfLength, CONTAINER.height / 2, z],
      [x + halfLength, CONTAINER.height / 2, z],
    ],
    VIEWS["load-planner"],
  );
}
