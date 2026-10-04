import { describe, expect, it } from "vitest";
import { ALL_SLOTS, quarantineSlotId, rackSlotId } from "@/domain/slots";
import { DEPOT, VAULT_SIZE, slotPosition } from "./layout";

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
