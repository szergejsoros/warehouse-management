import { describe, expect, it } from "vitest";
import { ALL_SLOTS, quarantineSlotId, rackSlotId } from "@/domain/slots";
import {
  CONTAINER,
  CONTAINER_SPOTS,
  containerFootprint,
  containerVaultPosition,
  DEPOT,
  DOCKS,
  GATE,
  PARKING,
  SITE,
  TREES,
  VAULT_SIZE,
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
