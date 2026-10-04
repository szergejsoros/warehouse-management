import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { findConflicts } from "./scheduling";
import type { CrewId, DepotState, Job, TruckId } from "./types";

const seed = generateSeed();
/** Sim time on day `day` of October 2026 at hh:00. */
const d = (day: number, hour: number) => Date.UTC(2026, 9, day, hour);

/** The seed's scheduled collection with this crew starting at this time. */
const seededJob = (crewId: CrewId, start: number) =>
  seed.jobs.find((j) => j.collection?.crewId === crewId && j.collection.start === start)!;

/** The seed with one job rebooked, or booked for the first time. */
function rebook(job: Job, crewId: CrewId, truckId: TruckId, start: number, end: number, fields: Partial<Job> = {}): DepotState {
  return {
    ...seed,
    jobs: seed.jobs.map((j) =>
      j.ref === job.ref
        ? { ...j, ...fields, status: "collection-scheduled", collection: { crewId, truckId, start, end } }
        : j,
    ),
  };
}

describe("findConflicts on the seed scenario", () => {
  it("flags only Thursday's double-booked T3, shared by crews A and D", () => {
    const thuA = seededJob("A", d(8, 8));
    const thuD = seededJob("D", d(8, 10));
    expect(findConflicts(seed)).toEqual([
      expect.objectContaining({ kind: "truck-double-booked", truckId: "T3", jobRefs: [thuA.ref, thuD.ref] }),
    ]);
  });
});

describe("truck double-booking", () => {
  it("flags a truck put on two collections that overlap", () => {
    // Tuesday: crew A has T3 08:00–14:00; crew B takes a tray job on T3 too.
    const tueA = seededJob("A", d(6, 8));
    const tray = seed.jobs.find((j) => j.status === "booked")!;
    const conflicts = findConflicts(rebook(tray, "B", "T3", d(6, 9), d(6, 15)));
    expect(conflicts).toContainEqual(
      expect.objectContaining({ kind: "truck-double-booked", truckId: "T3", jobRefs: [tueA.ref, tray.ref] }),
    );
  });

  it("allows a truck to run back-to-back collections", () => {
    const tray = seed.jobs.find((j) => j.status === "booked")!;
    const conflicts = findConflicts(rebook(tray, "B", "T3", d(6, 14), d(6, 18)));
    expect(conflicts.filter((c) => c.jobRefs.includes(tray.ref))).toEqual([]);
  });

  it("ignores collections already run", () => {
    // Monday's T1 run by crew A has been collected; another run on T1 at the same time is no clash.
    const monA = seededJob("A", d(5, 8));
    const collected = { ...seed, jobs: seed.jobs.map((j) => (j.ref === monA.ref ? { ...j, status: "collected" as const } : j)) };
    const tray = collected.jobs.find((j) => j.status === "booked")!;
    const state = {
      ...collected,
      jobs: collected.jobs.map((j) =>
        j.ref === tray.ref
          ? { ...j, status: "collection-scheduled" as const, collection: { crewId: "B" as const, truckId: "T1" as const, start: d(5, 8), end: d(5, 13) } }
          : j,
      ),
    };
    expect(findConflicts(state).filter((c) => c.jobRefs.includes(tray.ref))).toEqual([]);
  });

  it("clears once the clashing collections have ended, even before they are marked collected", () => {
    expect(findConflicts({ ...seed, simTime: d(8, 16) })).toEqual([]);
  });
});

describe("truck capacity", () => {
  // Saturday is quiet: only crew D on T2 08:00–12:00.
  const tray = seed.jobs.find((j) => j.status === "booked")!;

  it("flags a job whose survey volume exceeds its truck's capacity", () => {
    const conflicts = findConflicts(rebook(tray, "B", "T1", d(10, 8), d(10, 14), { surveyM3: 41.5 }));
    expect(conflicts).toContainEqual(
      expect.objectContaining({ kind: "over-capacity", truckId: "T1", jobRefs: [tray.ref], jobM3: 41.5, capacityM3: 35 }),
    );
  });

  it("allows a job that fills the truck exactly", () => {
    const conflicts = findConflicts(rebook(tray, "B", "T1", d(10, 8), d(10, 14), { surveyM3: 35 }));
    expect(conflicts.filter((c) => c.jobRefs.includes(tray.ref))).toEqual([]);
  });

  it("clears when the job moves to a bigger truck", () => {
    const conflicts = findConflicts(rebook(tray, "B", "T4", d(10, 8), d(10, 14), { surveyM3: 41.5 }));
    expect(conflicts.filter((c) => c.jobRefs.includes(tray.ref))).toEqual([]);
  });
});

describe("crew without a lead or driver", () => {
  /** The seed with crew C's members rewritten. */
  const withCrewC = (edit: (m: DepotState["crews"][number]["members"][number]) => object): DepotState => ({
    ...seed,
    crews: seed.crews.map((c) => (c.id === "C" ? { ...c, members: c.members.map((m) => ({ ...m, ...edit(m) })) } : c)),
  });
  // Crew C: Dean Hollis (driver, lead) and Marek Kowalski (packer); booked Mon, Wed and Fri.
  const crewCJobs = [seededJob("C", d(5, 9)), seededJob("C", d(7, 8)), seededJob("C", d(9, 8))].map((j) => j.ref);

  it("flags a scheduled crew with no lead, across its upcoming collections", () => {
    const conflicts = findConflicts(withCrewC(() => ({ lead: false })));
    expect(conflicts).toContainEqual(
      expect.objectContaining({ kind: "crew-incomplete", crewId: "C", missing: ["lead"], jobRefs: crewCJobs }),
    );
  });

  it("flags a scheduled crew with no driver", () => {
    const conflicts = findConflicts(withCrewC(() => ({ role: "porter" })));
    expect(conflicts).toContainEqual(
      expect.objectContaining({ kind: "crew-incomplete", crewId: "C", missing: ["driver"], jobRefs: crewCJobs }),
    );
  });

  it("names both when a crew has neither", () => {
    const conflicts = findConflicts(withCrewC(() => ({ role: "packer", lead: false })));
    expect(conflicts).toContainEqual(expect.objectContaining({ kind: "crew-incomplete", crewId: "C", missing: ["lead", "driver"] }));
  });

  it("leaves a crew with nothing booked alone", () => {
    const state = withCrewC(() => ({ lead: false }));
    const unbooked = {
      ...state,
      jobs: state.jobs.map((j) => (j.collection?.crewId === "C" ? { ...j, status: "collected" as const } : j)),
    };
    expect(findConflicts(unbooked).filter((c) => c.kind === "crew-incomplete")).toEqual([]);
  });
});

describe("crew double-booking", () => {
  it("flags a crew sent on two collections that overlap, even on different trucks", () => {
    // Tuesday: crew D runs T1 09:00–14:00; give it a tray job on T2 at 11:00 as well.
    const tueD = seededJob("D", d(6, 9));
    const tray = seed.jobs.find((j) => j.status === "booked")!;
    const conflicts = findConflicts(rebook(tray, "D", "T2", d(6, 11), d(6, 16)));
    // Earliest first: Tuesday's clash ahead of the seed's Thursday one.
    expect(conflicts).toEqual([
      expect.objectContaining({ kind: "crew-double-booked", crewId: "D", jobRefs: [tueD.ref, tray.ref] }),
      expect.objectContaining({ kind: "truck-double-booked", truckId: "T3" }),
    ]);
  });
});
