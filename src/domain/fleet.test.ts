import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { crewsToday, dockStatus, trucksToday } from "./fleet";
import { HOUR } from "./time";

const seed = generateSeed();
/** Sim time on day `day` of October 2026 at hh:00. */
const d = (day: number, hour: number) => Date.UTC(2026, 9, day, hour);

describe("trucksToday on the seed scenario", () => {
  it("lists all four trucks with Monday's runs: T1 with crew A, T3 with C, T4 with E, T2 free", () => {
    const trucks = trucksToday(seed);
    expect(trucks.map((t) => [t.id, t.reg, t.kind])).toEqual([
      ["T1", "GX21 RLO", "7.5t"],
      ["T2", "GX22 RLO", "7.5t"],
      ["T3", "GN70 RLO", "18t"],
      ["T4", "GN71 RLO", "18t"],
    ]);
    expect(trucks.map((t) => t.runs.map((r) => [r.crewId, r.start, r.end]))).toEqual([
      [["A", d(5, 8), d(5, 13)]],
      [],
      [["C", d(5, 9), d(5, 16)]],
      [["E", d(5, 8), d(5, 15)]],
    ]);
  });

  it("names each run's job, customer and collection suburb", () => {
    const [t1] = trucksToday(seed);
    const job = seed.jobs.find((j) => j.collection?.truckId === "T1" && j.collection.start === d(5, 8))!;
    expect(t1.runs[0]).toMatchObject({
      jobRef: job.ref,
      customer: job.customer,
      suburb: job.collectionAddress.suburb,
    });
  });

  it("shows Thursday's double-booked T3 with both runs, earliest first", () => {
    const thursday = { ...seed, simTime: d(8, 7) };
    const t3 = trucksToday(thursday).find((t) => t.id === "T3")!;
    expect(t3.runs.map((r) => [r.crewId, r.start])).toEqual([
      ["A", d(8, 8)],
      ["D", d(8, 10)],
    ]);
  });

  it("only counts runs that start today, even late in the evening", () => {
    const sundayNight = { ...seed, simTime: d(11, 23) + HOUR / 2 };
    expect(trucksToday(sundayNight).every((t) => t.runs.length === 0)).toBe(true);
  });
});

describe("crewsToday on the seed scenario", () => {
  it("lists crews A–E with their lead and size; on Monday A, C and E are out and B, D free", () => {
    const crews = crewsToday(seed);
    expect(crews.map((c) => [c.id, c.lead, c.size, c.runs.map((r) => r.truckId)])).toEqual([
      ["A", "Gary Whitfield", 3, ["T1"]],
      ["B", "Priya Sandhu", 4, []],
      ["C", "Dean Hollis", 2, ["T3"]],
      ["D", "Shaun O'Leary", 3, []],
      ["E", "Nathan Price", 4, ["T4"]],
    ]);
  });
});

describe("dockStatus", () => {
  it("puts the seed's two collected jobs on docks 1 and 2, earliest first", () => {
    const { docks, queued } = dockStatus(seed);
    expect(docks.map((dock) => [dock.dock, dock.job?.surveyM3, dock.job?.vaultCount])).toEqual([
      [1, 17.6, 3],
      [2, 11.2, 2],
    ]);
    expect(queued).toBe(0);
  });

  it("frees a dock once its job has been received", () => {
    const received = {
      ...seed,
      jobs: seed.jobs.map((j) => (j.surveyM3 === 17.6 && j.status === "collected" ? { ...j, status: "in-warehouse" as const } : j)),
    };
    expect(dockStatus(received).docks.map((dock) => dock.job?.surveyM3 ?? null)).toEqual([11.2, null]);
  });

  it("queues collected jobs beyond the two docks", () => {
    const busy = {
      ...seed,
      jobs: seed.jobs.map((j) =>
        j.status === "collection-scheduled" && j.collection!.start < d(6, 0) ? { ...j, status: "collected" as const } : j,
      ),
    };
    expect(dockStatus(busy)).toMatchObject({ queued: 3 });
  });
});
