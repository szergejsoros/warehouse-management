import { describe, expect, it } from "vitest";
import type { Preset } from "@/store/depot-store";
import { CONTAINER_SPOTS, DEPOT, DOCKS, PARKING, ROAD, slotPosition, type Vec3 } from "./layout";
import { CAMERA_DISTANCE, distanceToZoom, focusView, viewFor, zoomToDistance, type View } from "./views";

const CAMERA_PRESETS: Preset[] = ["overview", "warehouse", "yard", "load-planner", "sea"];
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("viewFor", () => {
  it("gives every camera preset a view within zoom range", () => {
    for (const preset of CAMERA_PRESETS) {
      const view = viewFor(preset);
      const d = distance(view.position, view.target);
      expect(d, preset).toBeGreaterThanOrEqual(CAMERA_DISTANCE.min);
      expect(d, preset).toBeLessThanOrEqual(CAMERA_DISTANCE.max);
      expect(view.position[1], preset).toBeGreaterThan(view.target[1]);
    }
  });

  it("aims each preset at a different part of the campus", () => {
    const targets = CAMERA_PRESETS.map((p) => viewFor(p).target);
    for (let i = 0; i < targets.length; i++) {
      for (let j = i + 1; j < targets.length; j++) {
        expect(distance(targets[i], targets[j]), `${CAMERA_PRESETS[i]} vs ${CAMERA_PRESETS[j]}`).toBeGreaterThan(8);
      }
    }
  });

  it("looks at the racks, the yard, the container bay and the road out", () => {
    const [wx, , wz] = viewFor("warehouse").target;
    expect(wx).toBeGreaterThan(0);
    expect(wx).toBeLessThan(DEPOT.width);
    expect(wz).toBeLessThan(DEPOT.depth);

    const [yx, , yz] = viewFor("yard").target;
    expect(yx).toBeGreaterThan(DOCKS[0].x0);
    expect(yx).toBeLessThan(PARKING[0].x1);
    expect(yz).toBeLessThan(PARKING[PARKING.length - 1].z1 + 4);

    const [lx, , lz] = viewFor("load-planner").target;
    const [cx] = CONTAINER_SPOTS[0];
    const middleZ = (CONTAINER_SPOTS[0][1] + CONTAINER_SPOTS[CONTAINER_SPOTS.length - 1][1]) / 2;
    expect(Math.hypot(lx - cx, lz - middleZ)).toBeLessThan(8);

    const [, , sz] = viewFor("sea").target;
    expect(sz).toBeGreaterThanOrEqual(ROAD.z0 - 6);
  });
});

/** Angle (degrees) between the camera's line of sight and the line from the camera to `point`. */
function offAxis({ position, target }: View, point: Vec3) {
  const sight = target.map((t, i) => t - position[i]);
  const ray = point.map((p, i) => p - position[i]);
  const dot = sight.reduce((n, s, i) => n + s * ray[i], 0);
  return (Math.acos(dot / (Math.hypot(...sight) * Math.hypot(...ray))) * 180) / Math.PI;
}

describe("focusView", () => {
  it("flies in close on a single vault, looking down at it", () => {
    const view = focusView({ kind: "vaults", slotIds: ["E-07-2"] });
    expect(view.target).toEqual(slotPosition("E-07-2"));
    expect(view.position[1]).toBeGreaterThan(view.target[1]);
    const d = distance(view.position, view.target);
    expect(d).toBeGreaterThanOrEqual(CAMERA_DISTANCE.min);
    expect(d).toBeLessThan(distance(viewFor("warehouse").position, viewFor("warehouse").target));
  });

  it("keeps every one of a job's vaults in shot, even when one is out in the quarantine bays", () => {
    const slotIds = ["A-01-1", "J-13-3", "Q-10"];
    const view = focusView({ kind: "vaults", slotIds });
    for (const id of slotIds) expect(offAxis(view, slotPosition(id)), id).toBeLessThan(15);
    expect(distance(view.position, view.target)).toBeLessThanOrEqual(CAMERA_DISTANCE.max);
  });

  it("frames a container on its spot in the bay, closer than the Load Planner preset", () => {
    for (let spot = 0; spot < CONTAINER_SPOTS.length; spot++) {
      const view = focusView({ kind: "container", spot });
      const [cx, cz] = CONTAINER_SPOTS[spot];
      expect(Math.hypot(view.target[0] - cx, view.target[2] - cz)).toBeLessThan(1);
      const lp = viewFor("load-planner");
      expect(distance(view.position, view.target)).toBeLessThan(distance(lp.position, lp.target));
    }
  });
});

describe("zoom", () => {
  it("runs from the farthest camera distance at 0 to the closest at 1", () => {
    expect(zoomToDistance(0)).toBeCloseTo(CAMERA_DISTANCE.max);
    expect(zoomToDistance(1)).toBeCloseTo(CAMERA_DISTANCE.min);
    expect(zoomToDistance(0.5)).toBeLessThan(zoomToDistance(0.4));
  });

  it("steps evenly on a log scale, so each notch feels the same", () => {
    const ratio = (z: number) => zoomToDistance(z) / zoomToDistance(z + 0.1);
    expect(ratio(0)).toBeCloseTo(ratio(0.8));
  });

  it("reads a camera distance back as the same zoom, clamped to 0–1", () => {
    for (const z of [0, 0.25, 0.6, 1]) expect(distanceToZoom(zoomToDistance(z))).toBeCloseTo(z);
    expect(distanceToZoom(CAMERA_DISTANCE.max * 2)).toBe(0);
    expect(distanceToZoom(1)).toBe(1);
  });
});
