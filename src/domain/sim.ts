import { openNextContainer } from "./sailings";
import { MINUTE } from "./time";
import type { CrewId, DepotState, SimTime, TruckId } from "./types";

/** A scheduled moment the sim clock passed; time-based transitions hang on these (PRD §6.6). */
export type SimEvent =
  | { type: "collection-start" | "collection-end"; at: SimTime; jobRef: string; crewId: CrewId; truckId: TruckId }
  | { type: "cutoff" | "sailing"; at: SimTime; sailingId: string };

/**
 * Moves the sim clock forward `minutes` sim minutes and applies the moments it
 * passed (PRD §6.6). Transitions hang on events, not on step size, so one big
 * jump (+1 day) lands where many small ticks do. Moments are applied a time at
 * a time, so a sailing opened along the way still has its own moments run.
 */
export function advance(state: DepotState, minutes: number): { state: DepotState; events: SimEvent[] } {
  if (minutes < 0) throw new RangeError(`The sim clock only runs forward (got ${minutes} minutes)`);
  const to = state.simTime + minutes * MINUTE;
  const events: SimEvent[] = [];
  let next: DepotState = { ...state, simTime: to };
  let passed = state.simTime;
  for (;;) {
    const due = eventsBetween(next, passed, to);
    if (due.length === 0) break;
    passed = due[0].at;
    const now = due.filter((e) => e.at === passed);
    next = now.reduce(applyEvent, next);
    events.push(...now);
  }
  return { state: next, events };
}

/**
 * What a moment changes in the depot. A collection's truck leaving changes no
 * job (the truck's whereabouts derive from the clock); its return brings the
 * goods in, so a still-scheduled job becomes Collected and waits at the dock.
 * A cut-off flags the sailing's containers that are still open. At sail time
 * its loaded containers sail with their jobs, an open one is shut out (its
 * jobs go back to store and the empty box leaves the bay), and a new container
 * opens for the next weekly sailing.
 */
function applyEvent(state: DepotState, event: SimEvent): DepotState {
  switch (event.type) {
    case "collection-start":
      return state;
    case "collection-end":
      return {
        ...state,
        jobs: state.jobs.map((j) =>
          j.ref === event.jobRef && j.status === "collection-scheduled" ? { ...j, status: "collected" } : j,
        ),
      };
    case "cutoff":
      return {
        ...state,
        containers: state.containers.map((c) =>
          c.sailingId === event.sailingId && c.status === "open" ? { ...c, cutoffMissed: true } : c,
        ),
      };
    case "sailing":
      return openNextContainer(sail(state, event.sailingId));
  }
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

function sail(state: DepotState, sailingId: string): DepotState {
  const onSailing = state.containers.filter((c) => c.sailingId === sailingId);
  const sailed = new Set(onSailing.filter((c) => c.status === "loaded").map((c) => c.id));
  const shutOut = new Set(onSailing.filter((c) => c.status === "open").map((c) => c.id));
  return {
    ...state,
    jobs: state.jobs.map((j) => {
      if (j.containerId === null) return j;
      if (sailed.has(j.containerId)) return { ...j, status: "sailed" };
      if (shutOut.has(j.containerId)) return { ...j, status: "in-warehouse", containerId: null };
      return j;
    }),
    containers: state.containers
      .filter((c) => !shutOut.has(c.id))
      .map((c) => (sailed.has(c.id) ? { ...c, status: "sailed" } : c)),
  };
}
