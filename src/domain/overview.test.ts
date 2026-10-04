import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { collectionsProgress, jobsByStage, shippingForecast, storageSummary } from "./overview";
import { DAY, HOUR, MINUTE } from "./time";
import type { Container, DepotState, Job, Sailing } from "./types";

const seed = generateSeed();
const d = (day: number, month = 10, hour = 12) => Date.UTC(2026, month - 1, day, hour);

/** A job built on a seed template; only the fields under test matter. */
const job = (ref: string, fields: Partial<Job>): Job => ({
  ...seed.jobs[0],
  ref,
  status: "in-warehouse",
  collection: null,
  containerId: null,
  ...fields,
});
const collectedOn = (end: number): Job["collection"] => ({ crewId: "A", truckId: "T1", start: end - 5 * HOUR, end });
const sailing = (id: string, sailsAt: number): Sailing => ({
  id,
  vessel: "Test",
  voyage: "1S",
  cutoffAt: sailsAt - 3 * DAY,
  sailsAt,
  etaAt: sailsAt + 45 * DAY,
});
const container = (id: string, sailingId: string): Container => ({ ...seed.containers[0], id, sailingId });

describe("jobsByStage on the seed scenario", () => {
  const stages = jobsByStage(generateSeed());

  it("counts each lifecycle stage from PRD §4", () => {
    expect(stages.booked).toBe(4);
    expect(stages["collection-scheduled"]).toBe(14);
    expect(stages.collected).toBe(2);
    // Two jobs in GRXU-401, one in GRXU-402.
    expect(stages.allocated).toBe(3);
    expect(stages.loaded).toBe(0);
  });

  it("lists every stage in lifecycle order, even empty ones", () => {
    expect(Object.keys(stages)).toEqual([
      "booked",
      "collection-scheduled",
      "collected",
      "in-warehouse",
      "allocated",
      "loaded",
      "sailed",
    ]);
  });
});

describe("shippingForecast", () => {
  // Wednesday of the week starting Mon 5 Oct; the forecast shows two weeks back and one ahead.
  const state: DepotState = {
    ...seed,
    simTime: d(7, 10, 10),
    sailings: [sailing("S-39", d(26, 9)), sailing("S-41", d(10)), sailing("S-42", d(17))],
    containers: [container("C-39", "S-39"), container("C-41", "S-41"), container("C-42", "S-42")],
    jobs: [
      job("too-old", { status: "sailed", vaultCount: 9, collection: collectedOn(d(14, 9)) }),
      job("last-week", { vaultCount: 3, collection: collectedOn(d(30, 9)) }),
      job("collected-monday", { vaultCount: 4, collection: collectedOn(d(6)) }),
      job("due-thursday", { status: "collection-scheduled", vaultCount: 2, collection: collectedOn(d(8)) }),
      job("not-scheduled", { status: "booked", vaultCount: 5 }),
      job("sailed-w39", { status: "sailed", vaultCount: 2, containerId: "C-39" }),
      job("for-w41-a", { status: "allocated", vaultCount: 3, containerId: "C-41" }),
      job("for-w41-b", { status: "allocated", vaultCount: 1, containerId: "C-41" }),
    ],
  };

  it("counts vaults coming in by collection week and going out by sailing week", () => {
    expect(shippingForecast(state)).toEqual([
      { weekStart: d(21, 9, 0), inbound: 0, outbound: 2, current: false },
      { weekStart: d(28, 9, 0), inbound: 3, outbound: 0, current: false },
      { weekStart: d(5, 10, 0), inbound: 6, outbound: 4, current: true },
      { weekStart: d(12, 10, 0), inbound: 0, outbound: 0, current: false },
    ]);
  });

  it("shows GRXU-401's 7 vaults leaving this week and GRXU-402's 3 next week in the seed", () => {
    const [, , thisWeek, nextWeek] = shippingForecast(seed);
    expect(thisWeek).toMatchObject({ weekStart: d(5, 10, 0), outbound: 7, current: true });
    expect(nextWeek.outbound).toBe(3);
  });
});

describe("collectionsProgress", () => {
  it("counts the week's collections, today's, and those already finished", () => {
    // Monday 13:30 in the seed: A/T1 08:00–13:00 is done; C/T3 and E/T4 are still out.
    const monday = { ...seed, simTime: d(5, 10, 13) + 30 * MINUTE };
    expect(collectionsProgress(monday)).toEqual({ thisWeek: 14, today: 3, done: 1 });
  });

  it("counts Thursday's double-booked truck as two collections", () => {
    const thursday = { ...seed, simTime: d(8, 10, 7) };
    expect(collectionsProgress(thursday)).toMatchObject({ today: 3, done: 8 });
  });
});

describe("storageSummary on the seed scenario", () => {
  it("shows the dock, quarantine and allocated vaults from PRD §4", () => {
    expect(storageSummary(seed)).toEqual({
      // 2 collected jobs at the dock: 17.6 m³ (3 vaults) and 11.2 m³ (2 vaults).
      atDock: { jobs: 2, vaults: 5 },
      // The damaged job's vault 3.
      quarantined: 1,
      // GRXU-401's 7 and GRXU-402's 3.
      allocated: 10,
    });
  });
});
