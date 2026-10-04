import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { loadAndSeal } from "./consolidation";
import { upcomingContainers } from "./kpis";
import { onTheWater } from "./sea";
import { advance, type SimEvent } from "./sim";
import type { DepotState } from "./types";
import { inboundAtDock } from "./warehouse";

describe("advance", () => {
  it("moves sim time forward by the given minutes", () => {
    const seed = generateSeed();
    const { state } = advance(seed, 90);
    expect(state.simTime).toBe(Date.UTC(2026, 9, 5, 8, 30));
    expect(seed.simTime).toBe(Date.UTC(2026, 9, 5, 7, 0));
  });

  it("emits the collections that start and end along the way, in time order", () => {
    // Monday in the seed: A/T1 08:00–13:00, C/T3 09:00–16:00, E/T4 08:00–15:00.
    const { events } = advance(generateSeed(), 6 * 60);
    expect(events.map(describeEvent)).toEqual([
      "08:00 collection-start T1",
      "08:00 collection-start T4",
      "09:00 collection-start T3",
      "13:00 collection-end T1",
    ]);
  });

  it("emits the next sailing's cut-off among Wednesday's collections", () => {
    const wednesday = advance(generateSeed(), 2 * 24 * 60).state;
    expect(advance(wednesday, 24 * 60).events.map(describeEvent)).toEqual([
      "08:00 collection-start T2",
      "08:00 collection-start T3",
      "09:00 collection-start T4",
      "13:00 collection-end T2",
      "13:00 cutoff S26-41",
      "15:00 collection-end T3",
      "16:00 collection-end T4",
    ]);
  });

  it("emits the sailing at its sail time", () => {
    const friday = advance(generateSeed(), 4 * 24 * 60).state;
    const sailings = advance(friday, 2 * 24 * 60).events.filter((e) => e.type === "sailing");
    expect(sailings.map(describeEvent)).toEqual(["13:00 sailing S26-41"]);
    expect(sailings[0].at).toBe(Date.UTC(2026, 9, 10, 13, 0));
  });

  it("skips nothing at high speed: one big jump emits what many small steps do", () => {
    const week = 7 * 24 * 60;
    const oneJump = advance(generateSeed(), week);

    // 60× ticks a sim hour per real second; 7 min steps also land between the hours.
    for (const step of [60, 7]) {
      const stepped = advanceInSteps(generateSeed(), week, step);
      expect(stepped.events).toEqual(oneJump.events);
      expect(stepped.state.simTime).toBe(oneJump.state.simTime);
    }

    // The seed week: 14 collections (start + end), plus the next sailing's cut-off and sail.
    expect(oneJump.events).toHaveLength(14 * 2 + 2);
  });

  it("emits a moment that falls exactly on the end of a step once, not again on the next step", () => {
    const toEight = advance(generateSeed(), 60);
    expect(toEight.state.simTime).toBe(Date.UTC(2026, 9, 5, 8, 0));
    expect(toEight.events.map(describeEvent)).toEqual(["08:00 collection-start T1", "08:00 collection-start T4"]);
    expect(advance(toEight.state, 1).events).toEqual([]);
  });

  it("still emits a collection's end after the job has moved on from scheduled", () => {
    // A later rule may move the job on when the truck leaves; its return must still fire.
    const seed = generateSeed();
    const t1Monday = seed.jobs.find((j) => j.collection?.truckId === "T1" && j.collection.start === Date.UTC(2026, 9, 5, 8))!;
    const moved = { ...seed, jobs: seed.jobs.map((j) => (j === t1Monday ? { ...j, status: "collected" as const } : j)) };
    const ends = advance(moved, 6 * 60).events.filter((e) => e.type === "collection-end");
    expect(ends.map(describeEvent)).toEqual(["13:00 collection-end T1"]);
  });

  it("changes nothing but the clock when a collection starts: the truck's trip runs off the clock", () => {
    const seed = generateSeed();
    const { state, events } = advance(seed, 60); // 08:00, T1 and T4 set off
    expect(events.map((e) => e.type)).toEqual(["collection-start", "collection-start"]);
    expect(state).toEqual({ ...seed, simTime: Date.UTC(2026, 9, 5, 8) });
  });

  it("leaves a job scheduled while its truck is out, and marks it Collected at the collection's end", () => {
    const seed = generateSeed();
    const t1Monday = seed.jobs.find((j) => j.collection?.truckId === "T1" && j.collection.start === Date.UTC(2026, 9, 5, 8))!;
    const statusAt = (state: DepotState) => state.jobs.find((j) => j.ref === t1Monday.ref)!.status;

    const truckOut = advance(seed, 5 * 60).state; // 12:00
    expect(statusAt(truckOut)).toBe("collection-scheduled");
    expect(inboundAtDock(truckOut).map((j) => j.ref)).not.toContain(t1Monday.ref);

    const truckBack = advance(truckOut, 60).state; // 13:00
    expect(statusAt(truckBack)).toBe("collected");
    expect(inboundAtDock(truckBack).map((j) => [j.ref, j.collectedAt])).toContainEqual([
      t1Monday.ref,
      Date.UTC(2026, 9, 5, 13),
    ]);
  });

  it("collects only the jobs whose collection ended: Monday evening has T1, T4 and T3 back", () => {
    const evening = advance(generateSeed(), 12 * 60).state; // Mon 19:00
    const collectedToday = evening.jobs.filter(
      (j) => j.status === "collected" && j.collection!.end > Date.UTC(2026, 9, 5),
    );
    expect(collectedToday.map((j) => j.collection!.truckId).sort()).toEqual(["T1", "T3", "T4"]);
    // Tuesday's collections are still to run.
    expect(evening.jobs.filter((j) => j.status === "collection-scheduled")).toHaveLength(11);
  });

  it("lands +1 day in the same state as playing through it at 60×, and as small steps", () => {
    const day = 24 * 60;
    const oneJump = advance(generateSeed(), day).state;
    expect(advanceInSteps(generateSeed(), day, 60).state).toEqual(oneJump);
    expect(advanceInSteps(generateSeed(), day, 7).state).toEqual(oneJump);
  });

  it("does not touch a job that is no longer scheduled when its collection ends", () => {
    // E.g. received early by hand: the end event must not move it back to Collected.
    const seed = generateSeed();
    const t1Monday = seed.jobs.find((j) => j.collection?.truckId === "T1" && j.collection.start === Date.UTC(2026, 9, 5, 8))!;
    const moved = { ...seed, jobs: seed.jobs.map((j) => (j === t1Monday ? { ...j, status: "in-warehouse" as const } : j)) };
    const after = advance(moved, 6 * 60).state;
    expect(after.jobs.find((j) => j.ref === t1Monday.ref)!.status).toBe("in-warehouse");
  });

  it("flags a container still open at its sailing's cut-off, and only that one", () => {
    const wednesday = advance(generateSeed(), 2 * 24 * 60).state; // Wed 07:00
    const flagged = (state: DepotState) => state.containers.filter((c) => c.cutoffMissed).map((c) => c.id);
    expect(flagged(wednesday)).toEqual([]);
    expect(flagged(advance(wednesday, 6 * 60 - 1).state)).toEqual([]); // 12:59
    expect(flagged(advance(wednesday, 6 * 60).state)).toEqual(["GRXU-401"]); // 13:00
  });

  it("does not flag a container loaded and sealed before the cut-off", () => {
    const sealed = loadAndSeal(generateSeed(), "GRXU-401");
    const afterCutoff = advance(sealed, 3 * 24 * 60).state;
    expect(afterCutoff.containers.find((c) => c.id === "GRXU-401")!.cutoffMissed).toBe(false);
  });

  it("sails a loaded container at sail time: it and its jobs become Sailed, and it is on the water", () => {
    const sealed = loadAndSeal(generateSeed(), "GRXU-401");
    const refs = sealed.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref);
    const friday = advance(sealed, 4 * 24 * 60).state; // Fri 07:00
    const beforeSail = advance(friday, 30 * 60 - 1).state; // Sat 12:59
    expect(beforeSail.containers.find((c) => c.id === "GRXU-401")!.status).toBe("loaded");

    const sailed = advance(beforeSail, 1).state; // Sat 13:00
    expect(sailed.containers.find((c) => c.id === "GRXU-401")!.status).toBe("sailed");
    expect(sailed.jobs.filter((j) => refs.includes(j.ref)).map((j) => j.status)).toEqual(["sailed", "sailed"]);
    expect(onTheWater(advance(sailed, 60).state).map((v) => v.containerId)).toContain("GRXU-401");
  });

  it("opens a new empty container for the next weekly sailing when one sails", () => {
    const sealed = loadAndSeal(generateSeed(), "GRXU-401");
    const sunday = advance(sealed, 6 * 24 * 60).state; // Sun 11 Oct 07:00
    const bay = upcomingContainers(sunday);
    expect(bay.map(({ container }) => container.id)).toEqual(["GRXU-402", "GRXU-403", "GRXU-404", "GRXU-405"]);

    const { container, sailing } = bay[3];
    expect(container).toMatchObject({ status: "open", type: "40HC", positions: 8, cutoffMissed: false });
    expect(sunday.jobs.some((j) => j.containerId === "GRXU-405")).toBe(false);
    expect(sailing).toMatchObject({
      id: "S26-45",
      voyage: "45S",
      cutoffAt: Date.UTC(2026, 10, 4, 13),
      sailsAt: Date.UTC(2026, 10, 7, 13),
      etaAt: Date.UTC(2026, 11, 22, 13),
    });
    expect(sailing.vessel).toEqual(expect.any(String));
  });

  it("shuts out a container still open at sail time: its jobs go back to store and the box is dropped", () => {
    const seed = generateSeed();
    const refs = seed.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref);
    const sunday = advance(seed, 6 * 24 * 60).state;

    expect(sunday.containers.map((c) => c.id)).not.toContain("GRXU-401");
    expect(sunday.jobs.filter((j) => refs.includes(j.ref)).map((j) => [j.status, j.containerId])).toEqual([
      ["in-warehouse", null],
      ["in-warehouse", null],
    ]);
    expect(onTheWater(sunday).map((v) => v.containerId)).not.toContain("GRXU-401");
    // The next weekly sailing still gets its container.
    expect(upcomingContainers(sunday).map(({ container }) => container.id)).toEqual([
      "GRXU-402",
      "GRXU-403",
      "GRXU-404",
      "GRXU-405",
    ]);
  });

  it("runs the sailings it opens along the way: three weeks in one jump land where hourly steps do", () => {
    const weeks = 3 * 7 * 24 * 60;
    const sealed = loadAndSeal(generateSeed(), "GRXU-401");
    const oneJump = advance(sealed, weeks);
    const stepped = advanceInSteps(sealed, weeks, 60);
    expect(oneJump.state).toEqual(stepped.state);
    expect(oneJump.events).toEqual(stepped.events);
    // Each week's cut-off and sailing fires once, in order, in the jump as in the steps.
    expect(oneJump.events.filter((e) => e.type !== "collection-start" && e.type !== "collection-end").map(describeEvent)).toEqual([
      "13:00 cutoff S26-41",
      "13:00 sailing S26-41",
      "13:00 cutoff S26-42",
      "13:00 sailing S26-42",
      "13:00 cutoff S26-43",
      "13:00 sailing S26-43",
    ]);
  });

  it("emits nothing for a zero-minute step", () => {
    const seed = generateSeed();
    expect(advance(seed, 0)).toEqual({ state: seed, events: [] });
  });

  it("refuses to run the clock backwards", () => {
    expect(() => advance(generateSeed(), -1)).toThrow(RangeError);
  });
});

/** Runs `advance` repeatedly, `step` minutes at a time, collecting every event. */
function advanceInSteps(state: DepotState, minutes: number, step: number) {
  const events: SimEvent[] = [];
  for (let done = 0; done < minutes; done += step) {
    const next = advance(state, Math.min(step, minutes - done));
    state = next.state;
    events.push(...next.events);
  }
  return { state, events };
}

/** "hh:mm type subject", for readable assertions. */
function describeEvent(e: SimEvent): string {
  const time = new Date(e.at).toISOString().slice(11, 16);
  const subject = "truckId" in e ? e.truckId : e.sailingId;
  return `${time} ${e.type} ${subject}`;
}
