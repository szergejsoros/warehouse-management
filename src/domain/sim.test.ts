import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { advance, type SimEvent } from "./sim";
import type { DepotState } from "./types";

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
