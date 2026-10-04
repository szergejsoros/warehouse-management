import type { Preset } from "@/store/depot-store";
import type { Vec3 } from "./layout";

export interface View {
  position: Vec3;
  target: Vec3;
}

/** How near and far the camera may get from what it looks at (metres). */
export const CAMERA_DISTANCE = { min: 8, max: 170 };

/** Where each sidebar preset puts the camera (PRD §5). */
const VIEWS: Record<Exclude<Preset, "crews" | "jobs">, View> = {
  /** The whole campus: depot, yard, container bay and the road. */
  overview: { position: [118, 96, 114], target: [42, 0, 33] },
  /** Into the cut-away depot, over racks A–J. */
  warehouse: { position: [52, 36, 56], target: [20, 0, 14] },
  /** The loading docks and truck parking. */
  yard: { position: [90, 46, 64], target: [55, 0, 14] },
  /** Close on the two open containers. */
  "load-planner": { position: [74, 28, 68], target: [60, 1, 34] },
  /** Out through the gate and down the road towards London Gateway. */
  sea: { position: [104, 30, 86], target: [62, 0, 50] },
};

export const OVERVIEW_VIEW = VIEWS.overview;

/** The camera view for `preset`, or null for panels, which open over the scene and leave the camera be (PRD §5.1). */
export const viewFor = (preset: Preset): View | null =>
  preset === "crews" || preset === "jobs" ? null : VIEWS[preset];

const LOG_RANGE = Math.log(CAMERA_DISTANCE.min / CAMERA_DISTANCE.max);

/** Camera distance for a zoom level: 0 is the farthest, 1 the closest, on a log scale. */
export const zoomToDistance = (zoom: number) => CAMERA_DISTANCE.max * Math.exp(zoom * LOG_RANGE);

/** The zoom level (0–1) that puts the camera `distance` away. */
export const distanceToZoom = (distance: number) =>
  Math.min(1, Math.max(0, Math.log(distance / CAMERA_DISTANCE.max) / LOG_RANGE));
