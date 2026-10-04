import { DAY, dayStartOf } from "./time";
import { inboundAtDock, type DockJob } from "./warehouse";
import type { CrewId, DepotState, SimTime, Truck, TruckId } from "./types";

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
}

/** Collections starting on the sim day, earliest first. */
function runsToday(state: DepotState): Run[] {
  const today = dayStartOf(state.simTime);
  return state.jobs
    .flatMap((job): Run[] => {
      const c = job.collection;
      if (!c || c.start < today || c.start >= today + DAY) return [];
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
  return state.trucks.map((truck) => ({ ...truck, runs: runs.filter((r) => r.truckId === truck.id) }));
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
