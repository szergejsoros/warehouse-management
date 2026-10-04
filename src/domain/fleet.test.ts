import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { crewsToday, dockStatus, truckPhase, trucksToday } from "./fleet";
import { advance } from "./sim";
import { HOUR } from "./time";

const seed = generateSeed();
/** Sim time on day `day` of October 2026 at hh:mm. */
const d = (day: number, hour: number, minute = 0) => Date.UTC(2026, 9, day, hour, minute);
/** The seed with the sim clock run forward to `at`, collections and all. */
const advanceTo = (at: number) => advance(seed, (at - seed.simTime) / 60_000).state;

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

describe("truckPhase: a collection's trip under the sim clock", () => {
  /** The seed at Monday hh:mm. */
  const monday = (hour: number, minute = 0) => ({ ...seed, simTime: Date.UTC(2026, 9, 5, hour, minute) });
  const t1 = (hour: number, minute = 0) => truckPhase(monday(hour, minute), "T1");

  it("keeps every truck in the yard before the day's first collection", () => {
    expect(seed.trucks.map((t) => truckPhase(seed, t.id).kind)).toEqual(["in-yard", "in-yard", "in-yard", "in-yard"]);
  });

  it("drives T1 out through the gate from its 08:00 start, taking an hour to leave the scene", () => {
    expect(t1(8)).toMatchObject({ kind: "leaving", progress: 0, run: { crewId: "A", start: d(5, 8), end: d(5, 13) } });
    expect(t1(8, 30)).toMatchObject({ kind: "leaving", progress: 0.5 });
    expect(t1(9)).toMatchObject({ kind: "out" });
    expect(t1(11, 59)).toMatchObject({ kind: "out" });
  });

  it("brings T1 back in through the gate in the hour before its 13:00 end, arriving at dock 1", () => {
    expect(t1(12)).toMatchObject({ kind: "returning", progress: 0, dock: 1 });
    expect(t1(12, 45)).toMatchObject({ kind: "returning", progress: 0.75, dock: 1 });
    expect(t1(13)).toMatchObject({ kind: "at-dock", dock: 1, run: { end: d(5, 13) } });
  });

  it("unloads for an hour, then drives back to its parking bay", () => {
    expect(t1(13, 59)).toMatchObject({ kind: "at-dock" });
    expect(t1(14)).toMatchObject({ kind: "reparking", progress: 0, dock: 1 });
    expect(t1(14, 10)).toMatchObject({ kind: "reparking", progress: 0.5 });
    expect(t1(14, 20)).toEqual({ kind: "in-yard" });
  });

  it("takes dock 2 while dock 1 is busy, and dock 1 again once it is free: Monday's T4 and T3", () => {
    // T4 turns in at 14:00 while T1 is still pulling off dock 1 (until 14:20); T3 turns in at 15:00.
    expect(truckPhase(monday(15), "T4")).toMatchObject({ kind: "at-dock", dock: 2 });
    expect(truckPhase(monday(16), "T3")).toMatchObject({ kind: "at-dock", dock: 1 });
  });

  it("sends trucks that are back together to different docks: Tuesday 14:00, T3 and T1", () => {
    const tuesday = { ...seed, simTime: d(6, 14) };
    const docks = ["T3", "T1"].map((id) => truckPhase(tuesday, id as "T1" | "T3"));
    expect(docks.map((p) => p.kind)).toEqual(["at-dock", "at-dock"]);
    expect(docks.map((p) => ("dock" in p ? p.dock : null)).sort()).toEqual([1, 2]);
  });

  it("only sends trucks for collections still to come in: a job received early stops its truck's trip", () => {
    const received = {
      ...seed,
      jobs: seed.jobs.map((j) =>
        j.collection?.truckId === "T1" && j.collection.start === d(5, 8) ? { ...j, status: "in-warehouse" as const } : j,
      ),
    };
    expect(truckPhase({ ...received, simTime: d(5, 10) }, "T1")).toEqual({ kind: "in-yard" });
    // Its Collected job keeps a returned truck at the dock.
    expect(truckPhase(advanceTo(d(5, 13, 30)), "T1")).toMatchObject({ kind: "at-dock" });
  });

  it("reads the phase at any moment passed in, for the 3D animation between clock ticks", () => {
    expect(truckPhase(seed, "T1", d(5, 8) + 15 * 60_000)).toMatchObject({ kind: "leaving", progress: 0.25 });
  });

  it("keeps a double-booked truck out on its earlier run", () => {
    const thursday = { ...seed, simTime: d(8, 11) };
    expect(truckPhase(thursday, "T3")).toMatchObject({ kind: "out", run: { crewId: "A", start: d(8, 8) } });
  });

  it("splits a collection shorter than two hours evenly between driving out and back", () => {
    const short = {
      ...seed,
      jobs: seed.jobs.map((j) =>
        j.collection?.truckId === "T1" && j.collection.start === d(5, 8)
          ? { ...j, collection: { ...j.collection, end: d(5, 9) } }
          : j,
      ),
    };
    expect(truckPhase({ ...short, simTime: d(5, 8) + 15 * 60_000 }, "T1")).toMatchObject({ kind: "leaving", progress: 0.5 });
    expect(truckPhase({ ...short, simTime: d(5, 8) + 30 * 60_000 }, "T1")).toMatchObject({ kind: "returning", progress: 0 });
  });
});

describe("trucksToday phase", () => {
  it("carries each truck's phase for the Yard / Fleet card", () => {
    const halfNine = { ...seed, simTime: d(5, 9) + HOUR / 2 };
    expect(trucksToday(halfNine).map((t) => t.phase.kind)).toEqual(["out", "in-yard", "leaving", "out"]);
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
