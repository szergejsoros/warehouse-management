import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { trucksToday, type TruckPhase } from "@/domain/fleet";
import { onTheWater } from "@/domain/sea";
import { ALL_SLOTS, quarantineSlotId, rackSlotId } from "@/domain/slots";
import {
  CONTAINER,
  CONTAINER_SPOTS,
  DOCK_HEIGHT,
  containerFootprint,
  containerVaultPosition,
  DEPOT,
  DOCKS,
  FORKLIFT_MOTION,
  FORKLIFT_PARK,
  forkliftDrive,
  forkliftPose,
  GATE,
  loadingTrips,
  PARKING,
  pointAlong,
  RACK,
  rackCentreZ,
  receivingPath,
  ROAD,
  SITE,
  TREES,
  TRUCK_LENGTH,
  TRUCK_WIDTH,
  truckPose,
  type TruckPose,
  type Vec3,
  VAULT_SIZE,
  RIVER,
  SHIP,
  shipPose,
  slotPosition,
} from "./layout";

const positions = ALL_SLOTS.map((s) => ({ id: s.id, p: slotPosition(s.id) }));

describe("slotPosition", () => {
  it("puts all 400 slots inside the depot walls, standing on or above the floor", () => {
    expect(positions).toHaveLength(400);
    for (const { p } of positions) {
      const [x, y, z] = p;
      expect(x - VAULT_SIZE.width / 2).toBeGreaterThan(0);
      expect(x + VAULT_SIZE.width / 2).toBeLessThan(DEPOT.width);
      expect(z - VAULT_SIZE.depth / 2).toBeGreaterThan(0);
      expect(z + VAULT_SIZE.depth / 2).toBeLessThan(DEPOT.depth);
      expect(y - VAULT_SIZE.height / 2).toBeGreaterThanOrEqual(0);
    }
  });

  it("never lets two vaults overlap", () => {
    const overlaps = (a: number[], b: number[]) =>
      Math.abs(a[0] - b[0]) < VAULT_SIZE.width &&
      Math.abs(a[1] - b[1]) < VAULT_SIZE.height &&
      Math.abs(a[2] - b[2]) < VAULT_SIZE.depth;
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        if (overlaps(positions[i].p, positions[j].p)) throw new Error(`${positions[i].id} overlaps ${positions[j].id}`);
      }
    }
  });

  it("stacks a bay's three levels straight up", () => {
    const [l1, l2, l3] = [1, 2, 3].map((level) => slotPosition(rackSlotId("C", 4, level)));
    expect([l2[0], l2[2]]).toEqual([l1[0], l1[2]]);
    expect([l3[0], l3[2]]).toEqual([l1[0], l1[2]]);
    expect(l1[1]).toBeLessThan(l2[1]);
    expect(l2[1]).toBeLessThan(l3[1]);
  });

  it("runs bays 1–13 along a rack and racks A–J one behind another", () => {
    expect(slotPosition(rackSlotId("A", 1, 1))[0]).toBeLessThan(slotPosition(rackSlotId("A", 13, 1))[0]);
    expect(slotPosition(rackSlotId("A", 1, 1))[2]).toBeLessThan(slotPosition(rackSlotId("J", 1, 1))[2]);
  });

  it("sets quarantine bays on the floor, below every rack slot", () => {
    const lowestRack = Math.min(...positions.filter((s) => !s.id.startsWith("Q")).map((s) => s.p[1]));
    expect(slotPosition(quarantineSlotId(1))[1]).toBeLessThan(lowestRack);
  });

  it("rejects an unknown slot id", () => {
    expect(() => slotPosition("Z-99-9")).toThrow();
  });
});

describe("yard and container bay layout", () => {
  type Rect = { name: string; x0: number; z0: number; x1: number; z1: number };
  const rects: Rect[] = footprints();

  it("keeps the depot, docks, parked trucks, container spots, gate and trees on the site plate", () => {
    for (const r of rects) {
      expect(r.x0, r.name).toBeGreaterThanOrEqual(SITE.x0);
      expect(r.x1, r.name).toBeLessThanOrEqual(SITE.x1);
      expect(r.z0, r.name).toBeGreaterThanOrEqual(SITE.z0);
      expect(r.z1, r.name).toBeLessThanOrEqual(SITE.z1);
    }
  });

  it("never stands two of them on the same ground", () => {
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const [a, b] = [rects[i], rects[j]];
        const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
        if (overlap) throw new Error(`${a.name} overlaps ${b.name}`);
      }
    }
  });

  it("puts both loading docks against the depot's yard-side wall", () => {
    expect(DOCKS).toHaveLength(2);
    for (const dock of DOCKS) {
      expect(dock.x0).toBeCloseTo(DEPOT.width + DEPOT.wallThickness);
      expect(dock.z0).toBeGreaterThan(0);
      expect(dock.z1).toBeLessThan(DEPOT.depth);
    }
  });

  it("stands a container's 8 vault positions in a row inside it, without overlap", () => {
    for (let spot = 0; spot < CONTAINER_SPOTS.length; spot++) {
      const { x0, z0, x1, z1 } = containerFootprint(spot);
      const centres = Array.from({ length: 8 }, (_, i) => containerVaultPosition(spot, i + 1));
      for (const [x, y, z] of centres) {
        expect(x - VAULT_SIZE.depth / 2).toBeGreaterThan(x0);
        expect(x + VAULT_SIZE.depth / 2).toBeLessThan(x1);
        expect(z - VAULT_SIZE.width / 2).toBeGreaterThan(z0);
        expect(z + VAULT_SIZE.width / 2).toBeLessThan(z1);
        expect(y - VAULT_SIZE.height / 2).toBeGreaterThanOrEqual(0);
        expect(y + VAULT_SIZE.height / 2).toBeLessThan(CONTAINER.height);
      }
      for (let i = 1; i < centres.length; i++) {
        expect(centres[i][0] - centres[i - 1][0]).toBeGreaterThanOrEqual(VAULT_SIZE.depth);
      }
    }
  });

  function footprints(): Rect[] {
    const t = DEPOT.wallThickness;
    return [
      { name: "depot", x0: -t, z0: -t, x1: DEPOT.width + t, z1: DEPOT.depth + t },
      ...DOCKS.map((d, i) => ({ name: `dock ${i + 1}`, ...d })),
      ...PARKING.map((p, i) => ({ name: `parking ${i + 1}`, ...p })),
      ...CONTAINER_SPOTS.map((_, i) => ({ name: `container spot ${i + 1}`, ...containerFootprint(i) })),
      { name: "gate", ...GATE },
      ...TREES.map(([x, z], i) => ({ name: `tree ${i + 1}`, x0: x - 1.5, z0: z - 1.5, x1: x + 1.5, z1: z + 1.5 })),
    ];
  }
});

describe("truckPose: a truck's place on its collection trip", () => {
  const run = trucksToday(generateSeed())[0].runs[0];
  const bayCentre = (bay: number) => [(PARKING[bay].x0 + PARKING[bay].x1) / 2, (PARKING[bay].z0 + PARKING[bay].z1) / 2];
  /** Where a 7.5t truck in bay 2 is at each 1% of a leg. */
  const sample = (phase: (progress: number) => TruckPhase) =>
    Array.from({ length: 101 }, (_, i) => truckPose(phase(i / 100), 1, "7.5t"));
  const passesTheGate = (poses: ReturnType<typeof sample>) =>
    poses.some(({ position: [x, , z], visible }) => visible && Math.abs(z - FENCE_Z_LINE) < 1 && x > GATE.x0 && x < GATE.x1);
  const FENCE_Z_LINE = (GATE.z0 + GATE.z1) / 2;

  it("stands a truck in the yard in its own parking bay, cab towards +x", () => {
    const { position, heading, visible } = truckPose({ kind: "in-yard" }, 2, "18t");
    expect([position[0], position[2]]).toEqual(bayCentre(2));
    expect(heading).toBe(0);
    expect(visible).toBe(true);
  });

  it("drives a leaving truck from its bay out through the gate and off the site along the road", () => {
    const leg = sample((progress) => ({ kind: "leaving", run, progress }));
    expect([leg[0].position[0], leg[0].position[2]]).toEqual(bayCentre(1));
    expect(passesTheGate(leg)).toBe(true);
    const [x, , z] = leg[100].position;
    expect(x).toBeGreaterThan(SITE.x1);
    expect(z).toBeGreaterThan(ROAD.z0);
    expect(z).toBeLessThan(ROAD.z1);
  });

  it("faces the way it drives: south down to the gate, then east along the road", () => {
    const leg = sample((progress) => ({ kind: "leaving", run, progress }));
    const southbound = leg.find(({ position: [, , z] }) => Math.abs(z - FENCE_Z_LINE) < 1)!;
    expect(southbound.heading).toBeCloseTo(-Math.PI / 2);
    expect(leg[99].heading).toBeCloseTo(0);
  });

  it("never drives two trucks that leave or return at the same moment into each other", () => {
    const clear = (phase: (progress: number) => TruckPhase, bays: [number, number], docks: [number, number] = [1, 2]) => {
      for (let i = 0; i <= 100; i++) {
        const [a, b] = bays.map((bay, j) =>
          truckPose({ ...phase(i / 100), ...("dock" in phase(0) ? { dock: docks[j] } : {}) } as TruckPhase, bay, "18t"),
        );
        if (a.visible && b.visible) expect(overlap(a, b), `bays ${bays} at ${i}%`).toBe(false);
      }
    };
    // E.g. Monday 08:00: T1 (bay 1) and T4 (bay 4) set off together.
    for (const pair of [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]] as [number, number][]) {
      clear((progress) => ({ kind: "leaving", run, progress }), pair);
      clear((progress) => ({ kind: "returning", run, dock: 1, progress }), pair, [1, 2]);
    }
  });

  it("hides a truck while it is out", () => {
    expect(truckPose({ kind: "out", run }, 1, "7.5t").visible).toBe(false);
  });

  it("brings a returning truck in off the road through the gate, backing onto its dock with the cab out", () => {
    const leg = sample((progress) => ({ kind: "returning", run, dock: 2, progress }));
    expect(leg[0].position[0]).toBeGreaterThan(SITE.x1);
    expect(passesTheGate(leg)).toBe(true);
    const docked = truckPose({ kind: "at-dock", run, dock: 2 }, 1, "7.5t");
    expect(leg[100]).toEqual(docked);
    const [x, , z] = docked.position;
    expect(x - TRUCK_LENGTH["7.5t"] / 2).toBeCloseTo(DOCKS[1].x1, 0);
    expect(z).toBe((DOCKS[1].z0 + DOCKS[1].z1) / 2);
    expect(docked.heading).toBe(0);
  });

  it("keeps to the left on the road: out in the lane nearer the yard, back in the far one", () => {
    const out = sample((progress) => ({ kind: "leaving", run, progress }))[100].position[2];
    const back = sample((progress) => ({ kind: "returning", run, dock: 1, progress }))[0].position[2];
    expect(out).toBeLessThan((ROAD.z0 + ROAD.z1) / 2);
    expect(back).toBeGreaterThan((ROAD.z0 + ROAD.z1) / 2);
  });

  it("drives a truck from the dock back to its bay after unloading", () => {
    const leg = sample((progress) => ({ kind: "reparking", run, dock: 1, progress }));
    expect(leg[0]).toEqual(truckPose({ kind: "at-dock", run, dock: 1 }, 1, "7.5t"));
    expect(leg[100]).toEqual(truckPose({ kind: "in-yard" }, 1, "7.5t"));
  });
});

/** Whether two 18t trucks' footprints overlap (separating axis test on their rectangles). */
function overlap(a: TruckPose, b: TruckPose): boolean {
  const corners = ({ position: [x, , z], heading }: TruckPose) => {
    const [fx, fz] = [Math.cos(heading), -Math.sin(heading)];
    const [l, w] = [TRUCK_LENGTH["18t"] / 2, TRUCK_WIDTH / 2];
    return [[l, w], [l, -w], [-l, -w], [-l, w]].map(([u, v]) => [x + fx * u - fz * v, z + fz * u + fx * v]);
  };
  const [ca, cb] = [corners(a), corners(b)];
  const axes = [a, b].flatMap(({ heading: h }) => [[Math.cos(h), -Math.sin(h)], [Math.sin(h), Math.cos(h)]]);
  return axes.every(([ax, az]) => {
    const project = (cs: number[][]) => cs.map(([x, z]) => x * ax + z * az);
    const [pa, pb] = [project(ca), project(cb)];
    return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa);
  });
}

describe("receivingPath", () => {
  const rackEnd = RACK.startX + RACK.length;

  it("carries a vault from its dock's apron, in at the door, to its slot", () => {
    for (const dock of [1, 2]) {
      for (const slotId of [rackSlotId("C", 4, 3), rackSlotId("J", 13, 1), quarantineSlotId(10)]) {
        const path = receivingPath(dock, slotId);
        const { x0, x1, z0, z1 } = DOCKS[dock - 1];
        expect(path[0]).toEqual([(x0 + x1) / 2, DOCK_HEIGHT + VAULT_SIZE.height / 2, (z0 + z1) / 2]);
        expect(path[1][0]).toBeLessThan(DEPOT.width);
        expect(path[1][2]).toBe(path[0][2]);
        expect(path.at(-1)).toEqual(slotPosition(slotId));
      }
    }
  });

  it("never drives through a rack: it crosses the racks' line only in the clear past their end, or along an aisle", () => {
    const racks = Array.from({ length: 10 }, (_, r) => rackCentreZ(r));
    for (const slot of ALL_SLOTS) {
      const path = receivingPath(1, slot.id);
      // Every leg but the last (into the slot) runs past the rack ends or between racks.
      for (let i = 1; i < path.length - 1; i++) {
        const [a, b] = [path[i - 1], path[i]];
        const pastRacks = Math.min(a[0], b[0]) > rackEnd + VAULT_SIZE.width / 2;
        const inAisle =
          a[2] === b[2] &&
          racks.every((z) => Math.abs(a[2] - z) >= RACK.depth / 2 + VAULT_SIZE.depth / 2);
        expect(pastRacks || inAisle, `${slot.id} leg ${i}`).toBe(true);
      }
    }
  });
});

describe("pointAlong", () => {
  const path: [number, number, number][] = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 0, 2],
  ];

  it("walks a path by share of its length, staying at either end outside 0–1", () => {
    expect(pointAlong(path, 0)).toEqual([0, 0, 0]);
    expect(pointAlong(path, 0.5)).toEqual([3, 0, 0]);
    expect(pointAlong(path, 0.75)).toEqual([4, 0, 0.5]);
    expect(pointAlong(path, 1)).toEqual([4, 0, 2]);
    expect(pointAlong(path, -1)).toEqual([0, 0, 0]);
    expect(pointAlong(path, 2)).toEqual([4, 0, 2]);
  });
});

describe("loadingTrips: the forklift's runs for a Load & seal", () => {
  const loads = [
    { vaultId: "J1-V1", slotId: rackSlotId("C", 10, 1), spot: 0, position: 3 },
    { vaultId: "J2-V1", slotId: rackSlotId("E", 4, 3), spot: 0, position: 5 },
  ];
  const trips = loadingTrips(loads);
  const last = (path: Vec3[]) => path[path.length - 1];

  it("fetches each vault from its slot and sets it down at its position, deepest in the container first", () => {
    expect(trips.map((t) => t.carrying)).toEqual([null, "J2-V1", null, "J1-V1", null]);
    expect(trips[1].path[0]).toEqual(slotPosition(rackSlotId("E", 4, 3)));
    expect(last(trips[1].path)).toEqual(containerVaultPosition(0, 5));
    expect(trips[3].path[0]).toEqual(slotPosition(rackSlotId("C", 10, 1)));
    expect(last(trips[3].path)).toEqual(containerVaultPosition(0, 3));
  });

  it("sets off from its parking spot by the bay, runs without gaps, and parks again", () => {
    expect(trips[0].path[0]).toEqual(FORKLIFT_PARK);
    trips.slice(1).forEach((trip, i) => expect(trip.path[0]).toEqual(last(trips[i].path)));
    expect(last(trips[trips.length - 1].path)).toEqual(FORKLIFT_PARK);
  });

  it("crosses the depot wall only through dock 2's door", () => {
    const doorZ = (DOCKS[1].z0 + DOCKS[1].z1) / 2;
    for (const { path } of trips) {
      path.slice(1).forEach((b, i) => {
        const a = path[i];
        if ((a[0] - DEPOT.width) * (b[0] - DEPOT.width) < 0) expect([a[2], b[2]]).toEqual([doorZ, doorZ]);
      });
    }
  });

  it("backs out of the rack and out of the container", () => {
    expect(trips.map((t) => t.reversing)).toEqual([false, true, true, true, true]);
  });
});

describe("forkliftPose", () => {
  const slotId = rackSlotId("E", 4, 3);
  const [toSlot, laden] = loadingTrips([{ vaultId: "J-V1", slotId, spot: 0, position: 8 }]);

  it("faces the rack while backing the vault out of its slot, then turns down the aisle", () => {
    const start = forkliftPose(laden, 0);
    expect(start.load).toEqual(slotPosition(slotId));
    expect(start.heading).toBeCloseTo(Math.PI / 2); // forks towards −z, the rack
    const alongAisle = forkliftPose(laden, 0.12);
    expect(alongAisle.load[1]).toBeCloseTo(CONTAINER.floor + VAULT_SIZE.height / 2);
    expect(alongAisle.heading).toBeCloseTo(0); // driving +x towards the docks
  });

  it("drives up onto the dock apron on the way out, and down again into the yard", () => {
    const grounds = Array.from({ length: 201 }, (_, i) => forkliftPose(laden, i / 200).ground);
    expect(Math.max(...grounds)).toBe(DOCK_HEIGHT);
    expect(grounds[0]).toBe(0);
    expect(grounds[200]).toBe(0);
  });

  it("ends with the vault at its container position, facing into the container", () => {
    const end = forkliftPose(laden, 1);
    expect(end.load).toEqual(containerVaultPosition(0, 8));
    expect(end.heading).toBeCloseTo(0);
    expect(forkliftPose(toSlot, 1).load).toEqual(slotPosition(slotId));
  });
});

describe("forkliftDrive: a run timed the way a forklift drives it", () => {
  const slotId = rackSlotId("E", 4, 3);
  const trips = loadingTrips([{ vaultId: "J-V1", slotId, spot: 0, position: 8 }]);
  const [toSlot, laden, home] = trips;
  const drive = forkliftDrive(laden);
  const samples = (n: number) => Array.from({ length: n + 1 }, (_, i) => drive.poseAt((i / n) * drive.seconds));

  it("goes from the slot to the vault's container position", () => {
    expect(drive.poseAt(0).load).toEqual(slotPosition(slotId));
    expect(drive.poseAt(drive.seconds).load).toEqual(containerVaultPosition(0, 8));
  });

  it("takes as long as driving its length at forklift speed, plus lifting, turning and setting the vault down", () => {
    const length = laden.path.slice(1).reduce((sum, b, i) => sum + Math.hypot(b[0] - laden.path[i][0], b[2] - laden.path[i][2]), 0);
    expect(drive.seconds).toBeGreaterThan(length / FORKLIFT_MOTION.drive + FORKLIFT_MOTION.handle);
    const load = trips.reduce((sum, trip, i) => sum + forkliftDrive(trip, i === trips.length - 1 ? 0 : undefined).seconds, 0);
    // One vault takes long enough to watch, without dragging.
    expect(load).toBeGreaterThan(8);
    expect(load).toBeLessThan(30);
  });

  it("never jumps: it pulls away, brakes and turns smoothly", () => {
    const poses = samples(2000);
    poses.slice(1).forEach((p, i) => {
      const q = poses[i];
      expect(Math.hypot(...p.load.map((v, k) => v - q.load[k]))).toBeLessThan(0.5);
      expect(Math.abs(Math.atan2(Math.sin(p.heading - q.heading), Math.cos(p.heading - q.heading)))).toBeLessThan(0.15);
    });
  });

  it("stops at each corner instead of cutting it", () => {
    const corner = laden.path[3];
    expect(samples(4000).some((p) => p.load.every((v, k) => Math.abs(v - corner[k]) < 1e-9))).toBe(true);
  });

  it("turns to its parking heading on the way home", () => {
    expect(forkliftDrive(home, 0).poseAt(Infinity).heading).toBe(0);
    expect(forkliftDrive(toSlot).poseAt(Infinity).load).toEqual(slotPosition(slotId));
  });
});

describe("shipPose: a ship's place on the river", () => {
  const hull = ([x, , z]: Vec3) => ({ x0: x - SHIP.length / 2, x1: x + SHIP.length / 2, z0: z - SHIP.beam / 2, z1: z + SHIP.beam / 2 });

  it("keeps a ship's hull on the water, beyond the site, from the start of its voyage to the end", () => {
    for (const lane of [0, 1]) {
      for (const progress of [-0.2, 0, 0.5, 1, 1.3]) {
        const { x0, x1, z0, z1 } = hull(shipPose(progress, lane).position);
        expect(x0).toBeGreaterThan(RIVER.x0);
        expect(x1).toBeLessThan(RIVER.x1);
        expect(z0).toBeGreaterThan(Math.max(RIVER.z0, SITE.z1));
        expect(z1).toBeLessThan(RIVER.z1);
      }
    }
  });

  it("sails downstream as the voyage goes on", () => {
    const xs = [0, 0.25, 0.5, 0.75, 1].map((p) => shipPose(p, 0).position[0]);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  });

  it("never has two of the seeded ships at sea overlapping", () => {
    const ships = onTheWater(generateSeed()).map((v) => hull(shipPose(v.progress, Number.parseInt(v.voyage) % 2).position));
    expect(ships.length).toBeGreaterThan(1);
    for (let i = 0; i < ships.length; i++) {
      for (let j = i + 1; j < ships.length; j++) {
        const [a, b] = [ships[i], ships[j]];
        expect(a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1, `ships ${i} and ${j}`).toBe(false);
      }
    }
  });
});
