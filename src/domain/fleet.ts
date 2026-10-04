import { DAY, dayStartOf, MINUTE } from "./time";
import { inboundAtDock, type DockJob } from "./warehouse";
import type { CrewId, DepotState, Job, SimTime, Truck, TruckId } from "./types";

export interface Run {
  jobRef: string;
  customer: string;
  /** London suburb the crew collects from. */
  suburb: string;
  crewId: CrewId;
  truckId: TruckId;
  start: SimTime;
  end: SimTime;
}

export interface TruckToday extends Truck {
  /** Collections starting today on this truck, earliest first. */
  runs: Run[];
  /** Where the truck is right now. */
  phase: TruckPhase;
}

/** Every booked collection as a run, earliest first. */
function allRuns(jobs: Job[]): Run[] {
  return jobs
    .flatMap((job): Run[] => {
      const c = job.collection;
      if (!c) return [];
      return [
        {
          jobRef: job.ref,
          customer: job.customer,
          suburb: job.collectionAddress.suburb,
          crewId: c.crewId,
          truckId: c.truckId,
          start: c.start,
          end: c.end,
        },
      ];
    })
    .sort((a, b) => a.start - b.start);
}

/** Collections starting on the sim day, earliest first. */
function runsToday(state: DepotState): Run[] {
  const today = dayStartOf(state.simTime);
  return allRuns(state.jobs).filter((r) => r.start >= today && r.start < today + DAY);
}

export interface CrewToday {
  id: CrewId;
  /** Name of the crew lead. */
  lead: string;
  size: number;
  /** Collections the crew runs today, earliest first; none means free. */
  runs: Run[];
}

/** Every crew with its lead and today's collections (Yard / Fleet card). */
export function crewsToday(state: DepotState): CrewToday[] {
  const runs = runsToday(state);
  return state.crews.map((crew) => ({
    id: crew.id,
    lead: crew.members.find((m) => m.lead)?.name ?? "No lead",
    size: crew.members.length,
    runs: runs.filter((r) => r.crewId === crew.id),
  }));
}

/** Every truck with the collections it runs today (Yard / Fleet card). */
export function trucksToday(state: DepotState): TruckToday[] {
  const runs = runsToday(state);
  return state.trucks.map((truck) => ({
    ...truck,
    runs: runs.filter((r) => r.truckId === truck.id),
    phase: truckPhase(state, truck.id),
  }));
}

/** Sim minutes each part of a collection trip takes (PRD §6.1). */
export const TRIP_MINUTES = {
  /** Each way: parking bay → gate → off along the road, and back along it → gate → a loading dock. */
  drive: 60,
  /** Standing at the dock while the goods come off. */
  unload: 60,
  /** Dock → parking bay. */
  repark: 20,
};

/**
 * Where a truck is on a collection trip. `progress` (0–1) runs along a leg that
 * is driven in the yard; while `out` the truck is off the scene.
 */
export type TruckPhase =
  | { kind: "in-yard" }
  | { kind: "leaving"; run: Run; progress: number }
  | { kind: "out"; run: Run }
  | { kind: "returning"; run: Run; dock: number; progress: number }
  | { kind: "at-dock"; run: Run; dock: number }
  | { kind: "reparking"; run: Run; dock: number; progress: number };

/** Whether the truck is off on a collection, from leaving its bay until back in through the gate. */
export const isAway = (phase: TruckPhase) =>
  phase.kind === "leaving" || phase.kind === "out" || phase.kind === "returning";

/** Whether the truck is driving a leg in the yard, so the 3D has to keep moving it. */
export const isDriving = (phase: TruckPhase): phase is Extract<TruckPhase, { progress: number }> => "progress" in phase;

/** How long a run's truck takes to drive out, and back in: an hour each, or half the run if it is shorter. */
const driveTime = (run: Run) => Math.min(TRIP_MINUTES.drive * MINUTE, (run.end - run.start) / 2);

/** From turning in at the gate until back in its bay: when a returning truck has a dock to itself. */
const dockWindow = (run: Run) => ({
  from: run.end - driveTime(run),
  to: run.end + (TRIP_MINUTES.unload + TRIP_MINUTES.repark) * MINUTE,
});

/**
 * The loading dock (1-based) each run's truck backs onto: the first dock free
 * for its whole visit, earliest back first. With every dock taken it shares dock 1.
 */
function dockAssignments(runs: Run[]): Map<string, number> {
  const docks = new Map<string, number>();
  const taken: { dock: number; to: SimTime }[] = [];
  for (const run of [...runs].sort((a, b) => a.end - b.end)) {
    const { from, to } = dockWindow(run);
    const busy = new Set(taken.filter((t) => t.to > from).map((t) => t.dock));
    const dock = Array.from({ length: DOCK_COUNT }, (_, i) => i + 1).find((n) => !busy.has(n)) ?? 1;
    docks.set(run.jobRef, dock);
    taken.push({ dock, to });
  }
  return docks;
}

/** The trips trucks make: runs whose goods are still to come in or wait at the dock, and the dock each backs onto. */
interface TripPlan {
  runs: Run[];
  docks: Map<string, number>;
}

/** Jobs only change by replacement, so the plan is worked out once per jobs list, not on every 3D frame. */
const plans = new WeakMap<Job[], TripPlan>();

function tripPlan(jobs: Job[]): TripPlan {
  let plan = plans.get(jobs);
  if (!plan) {
    const runs = allRuns(jobs.filter((j) => j.status === "collection-scheduled" || j.status === "collected"));
    plan = { runs, docks: dockAssignments(runs) };
    plans.set(jobs, plan);
  }
  return plan;
}

/**
 * Where a truck is at `at` (default: now), purely from its bookings and the
 * clock, so the Yard / Fleet card and the 3D trip always agree, however far
 * the clock jumps. A double-booked truck follows its earlier run.
 */
export function truckPhase(state: DepotState, truckId: TruckId, at: SimTime = state.simTime): TruckPhase {
  const { runs, docks } = tripPlan(state.jobs);
  for (const run of runs) {
    if (run.truckId !== truckId || at < run.start || at >= dockWindow(run).to) continue;

    const { start, end } = run;
    const drive = driveTime(run);
    const unloaded = end + TRIP_MINUTES.unload * MINUTE;
    const dock = docks.get(run.jobRef)!;
    if (at < start + drive) return { kind: "leaving", run, progress: (at - start) / drive };
    if (at < end - drive) return { kind: "out", run };
    if (at < end) return { kind: "returning", run, dock, progress: (at - (end - drive)) / drive };
    if (at < unloaded) return { kind: "at-dock", run, dock };
    return { kind: "reparking", run, dock, progress: (at - unloaded) / (TRIP_MINUTES.repark * MINUTE) };
  }
  return { kind: "in-yard" };
}

/** The yard has two loading docks (PRD §5). */
export const DOCK_COUNT = 2;

export interface DockStatus {
  docks: { dock: number; job: DockJob | null }[];
  /** Collected jobs waiting for a free dock. */
  queued: number;
}

/** Which collected job stands at each loading dock, earliest collected first (Yard / Fleet card). */
export function dockStatus(state: DepotState): DockStatus {
  const waiting = inboundAtDock(state);
  return {
    docks: Array.from({ length: DOCK_COUNT }, (_, i) => ({ dock: i + 1, job: waiting[i] ?? null })),
    queued: Math.max(0, waiting.length - DOCK_COUNT),
  };
}
