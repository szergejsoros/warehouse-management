import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import {
  MAX_VAULTS,
  nearestFreeSlots,
  pickSlot,
  planReceiving,
  quarantineVault,
  receiveJob,
  setNote,
  setVaultCount,
} from "./receiving";
import { deriveAlerts } from "./alerts";
import { deriveKpis } from "./kpis";
import { ALL_SLOTS } from "./slots";
import type { DepotState } from "./types";

const seed = generateSeed();
/** The two jobs waiting at the dock: 3 vaults (17.6 m³), then 2 (11.2 m³). */
const [dockJob, secondDockJob] = seed.jobs.filter((j) => j.status === "collected");

/** The seed with every vault gone from the racks. */
const emptyDepot: DepotState = { ...seed, vaults: [] };

/** `state` with a vault standing in each of `slotIds`. */
const withVaultsIn = (state: DepotState, slotIds: string[]): DepotState => ({
  ...state,
  vaults: [
    ...state.vaults,
    ...slotIds.map((slotId, i) => ({
      id: `TEST-V${i + 1}`,
      jobRef: "TEST",
      location: { kind: "slot" as const, slotId },
      cargoM3: 6,
      grossKg: 600,
    })),
  ],
});

describe("nearestFreeSlots", () => {
  it("works from rack A, the bay nearest the docks first, ground level up", () => {
    expect(nearestFreeSlots(emptyDepot, 4)).toEqual(["A-13-1", "A-13-2", "A-13-3", "A-12-1"]);
  });

  it("passes over occupied slots", () => {
    const state = withVaultsIn(emptyDepot, ["A-13-1", "A-13-3"]);
    expect(nearestFreeSlots(state, 3)).toEqual(["A-13-2", "A-12-1", "A-12-2"]);
  });

  it("passes over slots already held for other vaults", () => {
    expect(nearestFreeSlots(emptyDepot, 2, ["A-13-1", "A-13-2"])).toEqual(["A-13-3", "A-12-1"]);
  });
});

describe("nearestFreeSlots, when racks fill up", () => {
  const rackSlots = ALL_SLOTS.filter((s) => s.kind === "rack").map((s) => s.id);

  it("moves on to the next rack once one is full", () => {
    const state = withVaultsIn(emptyDepot, rackSlots.filter((id) => id.startsWith("A-")));
    expect(nearestFreeSlots(state, 2)).toEqual(["B-13-1", "B-13-2"]);
  });

  it("returns only what is free when the racks are nearly full, and nothing when full", () => {
    const nearlyFull = withVaultsIn(emptyDepot, rackSlots.filter((id) => id !== "J-01-3"));
    expect(nearestFreeSlots(nearlyFull, 3)).toEqual(["J-01-3"]);
    expect(nearestFreeSlots(withVaultsIn(emptyDepot, rackSlots), 3)).toEqual([]);
  });

  it("puts the seed's first dock job into rack C, the first rack with space", () => {
    expect(nearestFreeSlots(seed, 3).every((id) => id.startsWith("C-"))).toBe(true);
  });
});

describe("planReceiving", () => {
  it("starts from the survey's vault count, in the nearest free slots, with no note", () => {
    expect(planReceiving(seed, dockJob.ref)).toEqual({
      jobRef: dockJob.ref,
      slots: nearestFreeSlots(seed, 3),
      note: "",
    });
  });

  it("refuses a job that is not waiting at the dock", () => {
    const stored = seed.jobs.find((j) => j.status === "in-warehouse")!;
    expect(() => planReceiving(seed, stored.ref)).toThrow();
  });
});

describe("setVaultCount", () => {
  const plan = { jobRef: dockJob.ref, slots: ["C-13-1", "C-13-2", "C-13-3"], note: "" };

  it("puts each extra vault in the nearest slot not already planned", () => {
    expect(setVaultCount(emptyDepot, plan, 5).slots).toEqual(["C-13-1", "C-13-2", "C-13-3", "A-13-1", "A-13-2"]);
  });

  it("drops the last vaults when the count goes down", () => {
    const fourVaults = { ...plan, slots: [...plan.slots, "C-12-1"] };
    const roomy = { ...emptyDepot, jobs: emptyDepot.jobs.map((j) => (j.ref === dockJob.ref ? { ...j, surveyM3: 12 } : j)) };
    expect(setVaultCount(roomy, fourVaults, 2).slots).toEqual(["C-13-1", "C-13-2"]);
  });

  it("keeps enough vaults for the survey at 7 m³ each, and no more than a container's 8", () => {
    // 17.6 m³ needs 3 vaults.
    expect(setVaultCount(emptyDepot, plan, 1).slots).toHaveLength(3);
    expect(setVaultCount(emptyDepot, plan, 20).slots).toHaveLength(MAX_VAULTS);
    expect(MAX_VAULTS).toBe(8);
  });

  it("adds only as many vaults as there are free slots", () => {
    const rackSlots = ALL_SLOTS.filter((s) => s.kind === "rack").map((s) => s.id);
    const oneFree = withVaultsIn(emptyDepot, rackSlots.filter((id) => !plan.slots.includes(id) && id !== "J-01-1"));
    expect(setVaultCount(oneFree, plan, 6).slots).toEqual([...plan.slots, "J-01-1"]);
  });
});

describe("pickSlot", () => {
  const plan = { jobRef: dockJob.ref, slots: ["C-13-1", "C-13-2", "C-13-3"], note: "" };
  const state = withVaultsIn(emptyDepot, ["D-05-2"]);

  it("re-assigns a vault to an empty slot", () => {
    expect(pickSlot(state, plan, 1, "F-07-3").slots).toEqual(["C-13-1", "F-07-3", "C-13-3"]);
  });

  it("can't pick an occupied slot", () => {
    expect(() => pickSlot(state, plan, 1, "D-05-2")).toThrow(/occupied/);
  });

  it("swaps two vaults when the slot is planned for the other one", () => {
    expect(pickSlot(state, plan, 0, "C-13-3").slots).toEqual(["C-13-3", "C-13-2", "C-13-1"]);
  });

  it("only picks rack slots, and only for a vault in the plan", () => {
    expect(() => pickSlot(state, plan, 0, "Q-05")).toThrow();
    expect(() => pickSlot(state, plan, 0, "Z-99-9")).toThrow();
    expect(() => pickSlot(state, plan, 3, "F-07-3")).toThrow();
  });
});

describe("damage notes and quarantine", () => {
  const plan = planReceiving(seed, dockJob.ref);
  const noted = setNote(seed, plan, "Wardrobe door split in transit.");

  it("routes a vault to the nearest free floor quarantine bay once damage is noted", () => {
    // The seed's damaged job already has a vault in Q-01.
    expect(quarantineVault(seed, noted, 2, true).slots).toEqual([...plan.slots.slice(0, 2), "Q-02"]);
  });

  it("gives each quarantined vault its own bay, and brings one back to the nearest free rack slot", () => {
    const both = quarantineVault(seed, quarantineVault(seed, noted, 0, true), 1, true);
    expect(both.slots.slice(0, 2)).toEqual(["Q-02", "Q-03"]);
    expect(quarantineVault(seed, both, 0, false).slots[0]).toBe(nearestFreeSlots(seed, 1, both.slots)[0]);
  });

  it("only quarantines a vault when damage is noted", () => {
    expect(() => quarantineVault(seed, plan, 0, true)).toThrow(/note/i);
  });

  it("brings quarantined vaults back to the racks when the note is cleared", () => {
    const cleared = setNote(seed, quarantineVault(seed, noted, 2, true), "  ");
    expect(cleared.slots).toEqual(plan.slots);
    expect(cleared.note).toBe("  ");
  });
});

describe("receiveJob", () => {
  const plan = planReceiving(seed, dockJob.ref);
  const received = receiveJob(seed, plan);
  const job = received.jobs.find((j) => j.ref === dockJob.ref)!;
  const vaults = received.vaults.filter((v) => v.jobRef === dockJob.ref);

  it("puts the seed's 3-vault dock job into rack C, taking the depot to 290/400", () => {
    expect(vaults.map((v) => v.location)).toEqual(plan.slots.map((slotId) => ({ kind: "slot", slotId })));
    expect(plan.slots.every((id) => id.startsWith("C-"))).toBe(true);
    const { vaultsInStore, vaultCapacity } = deriveKpis(received);
    expect([vaultsInStore, vaultCapacity]).toEqual([290, 400]);
  });

  it("moves the job to In warehouse, received now", () => {
    expect(job.status).toBe("in-warehouse");
    expect(job.receivedAt).toBe(seed.simTime);
    expect(job.damage).toBe(false);
  });

  it("names the vaults after the job and shares the survey's volume and weight between them", () => {
    expect(vaults.map((v) => v.id)).toEqual([1, 2, 3].map((n) => `${dockJob.ref}-V${n}`));
    expect(vaults.reduce((n, v) => n + v.cargoM3, 0)).toBeCloseTo(17.6, 5);
    for (const v of vaults) {
      expect(v.cargoM3).toBeLessThanOrEqual(7);
      expect(v.grossKg).toBeGreaterThanOrEqual(400);
      expect(v.grossKg).toBeLessThanOrEqual(900);
    }
  });

  it("records a confirmed vault count that differs from the survey's", () => {
    const four = receiveJob(seed, setVaultCount(seed, plan, 4));
    expect(four.jobs.find((j) => j.ref === dockJob.ref)!.vaultCount).toBe(4);
    expect(four.vaults.filter((v) => v.jobRef === dockJob.ref)).toHaveLength(4);
  });

  it("raises a damage alert for a note, and puts a quarantined vault in its floor bay", () => {
    const note = "Wardrobe door split in transit.";
    const damaged = receiveJob(seed, quarantineVault(seed, setNote(seed, plan, note), 2, true));
    const job = damaged.jobs.find((j) => j.ref === dockJob.ref)!;
    expect(job.damage).toBe(true);
    expect(job.notes).toEqual([note]);
    expect(deriveAlerts(damaged).some((a) => a.type === "damage" && a.target.id === dockJob.ref)).toBe(true);
    expect(damaged.vaults.find((v) => v.id === `${dockJob.ref}-V3`)!.location).toEqual({ kind: "slot", slotId: "Q-02" });
  });

  it("refuses a plan that no longer fits the depot", () => {
    // Another job took the planned slots first.
    const other = receiveJob(seed, planReceiving(seed, secondDockJob.ref));
    expect(() => receiveJob(other, plan)).toThrow(/occupied/);
    expect(() => receiveJob(received, plan)).toThrow(/dock/);
    expect(() => receiveJob(seed, { ...plan, slots: [plan.slots[0], plan.slots[0], plan.slots[1]] })).toThrow();
    expect(() => receiveJob(seed, { ...plan, slots: plan.slots.slice(0, 1) })).toThrow();
    expect(() => receiveJob(seed, { ...plan, slots: [...plan.slots.slice(0, 2), "Q-02"] })).toThrow(/note/i);
  });
});
