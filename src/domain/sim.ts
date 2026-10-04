import { MINUTE } from "./time";
import type { CrewId, DepotState, SimTime, TruckId } from "./types";

/**
 * A scheduled moment the sim clock passed. Later tickets hang time-based
 * transitions on these (truck trips, cut-off, sailing; PRD §6.6).
 */
export type SimEvent =
  | { type: "collection-start" | "collection-end"; at: SimTime; jobRef: string; crewId: CrewId; truckId: TruckId }
  | { type: "cutoff" | "sailing"; at: SimTime; sailingId: string };

/** Moves the sim clock forward `minutes` sim minutes (PRD §6.6). */
export function advance(state: DepotState, minutes: number): { state: DepotState; events: SimEvent[] } {
  if (minutes < 0) throw new RangeError(`The sim clock only runs forward (got ${minutes} minutes)`);
  const from = state.simTime;
  const to = from + minutes * MINUTE;
  return { state: { ...state, simTime: to }, events: eventsBetween(state, from, to) };
}

/**
 * Every scheduled moment in (from, to], earliest first. The window is half-open
 * so back-to-back steps emit each moment exactly once. Ties keep collections
 * (in job order) ahead of sailings.
 */
function eventsBetween(state: DepotState, from: SimTime, to: SimTime): SimEvent[] {
  const events: SimEvent[] = [];
  const inWindow = (at: SimTime) => at > from && at <= to;
  for (const job of state.jobs) {
    // Keyed on the booking, not the status, so a job moved on at the start still fires its end.
    if (!job.collection) continue;
    const { start, end, crewId, truckId } = job.collection;
    for (const [type, at] of [
      ["collection-start", start],
      ["collection-end", end],
    ] as const) {
      if (inWindow(at)) events.push({ type, at, jobRef: job.ref, crewId, truckId });
    }
  }
  for (const sailing of state.sailings) {
    for (const [type, at] of [
      ["cutoff", sailing.cutoffAt],
      ["sailing", sailing.sailsAt],
    ] as const) {
      if (inWindow(at)) events.push({ type, at, sailingId: sailing.id });
    }
  }
  return events.sort((a, b) => a.at - b.at);
}
