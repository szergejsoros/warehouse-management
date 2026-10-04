import { fillStats, isOverweight } from "./consolidation";
import { findConflicts, type Conflict } from "./scheduling";
import { locateContainer, locateJob, type SearchTarget } from "./search";
import { DAY, HOUR } from "./time";
import type { Alert, DepotState, JobStatus } from "./types";

/** Stages in which a job's goods are physically in the depot. */
const IN_DEPOT: JobStatus[] = ["collected", "in-warehouse", "allocated", "loaded"];

/** An open container is flagged from this long before its cut-off ... */
export const CUTOFF_WARNING_MS = 48 * HOUR;
/** ... while it is less than this full (%). */
export const CUTOFF_FILL_TARGET_PCT = 85;

/** Open containers under 85% full within 48 h of their sailing's cut-off. */
function cutoffAlerts(state: DepotState): Alert[] {
  return state.containers
    .filter((c) => c.status === "open")
    .flatMap((c): Alert[] => {
      const { cutoffAt } = state.sailings.find((s) => s.id === c.sailingId)!;
      const toGo = cutoffAt - state.simTime;
      if (toGo <= 0 || toGo > CUTOFF_WARNING_MS) return [];
      if (fillStats(state, c.id).fillPct >= CUTOFF_FILL_TARGET_PCT) return [];
      return [
        {
          id: `cutoff-approaching:${c.id}`,
          type: "cutoff-approaching",
          severity: "warning",
          target: { kind: "container", id: c.id },
          createdAt: cutoffAt - CUTOFF_WARNING_MS,
        },
      ];
    });
}

/** Containers still open after their sailing's cut-off, which will be shut out at sail time. */
function cutoffMissedAlerts(state: DepotState): Alert[] {
  return state.containers
    .filter((c) => c.cutoffMissed && c.status === "open")
    .map((c) => ({
      id: `cutoff-missed:${c.id}`,
      type: "cutoff-missed",
      severity: "critical",
      target: { kind: "container", id: c.id },
      createdAt: state.sailings.find((s) => s.id === c.sailingId)!.cutoffAt,
    }));
}

/** A job stored longer than this without being allocated is flagged. */
export const LONG_STORAGE_MS = 30 * DAY;

/** Jobs stored over 30 days and not allocated. */
function longStorageAlerts(state: DepotState): Alert[] {
  return state.jobs
    .filter((j) => j.status === "in-warehouse" && j.receivedAt !== null)
    .filter((j) => state.simTime - j.receivedAt! > LONG_STORAGE_MS)
    .map((j) => ({
      id: `long-storage:${j.ref}`,
      type: "long-storage",
      severity: "warning",
      target: { kind: "job", id: j.ref },
      createdAt: j.receivedAt! + LONG_STORAGE_MS,
    }));
}

/** Damage noted at receiving, while the goods are still in the depot. */
function damageAlerts(state: DepotState): Alert[] {
  return state.jobs
    .filter((j) => j.damage && IN_DEPOT.includes(j.status))
    .map((j) => ({
      id: `damage:${j.ref}`,
      type: "damage",
      severity: "critical",
      target: { kind: "job", id: j.ref },
      createdAt: j.receivedAt ?? state.simTime,
    }));
}

/** Containers not yet sailed whose vaults weigh more than their max payload. */
function overweightAlerts(state: DepotState): Alert[] {
  return state.containers
    .filter((c) => c.status !== "sailed" && isOverweight(c, fillStats(state, c.id)))
    .map((c) => ({
      id: `overweight:${c.id}`,
      type: "overweight",
      severity: "critical",
      target: { kind: "container", id: c.id },
      createdAt: state.simTime,
    }));
}

const schedulingAlertId = (conflict: Conflict) => `scheduling-conflict:${conflict.id}`;

/** The scheduling conflict a "Scheduling conflict" alert was raised for. */
export const conflictOf = (state: DepotState, alert: Alert): Conflict | undefined =>
  findConflicts(state).find((c) => schedulingAlertId(c) === alert.id);

/** Scheduling conflicts among upcoming collections; a double-booking is critical. */
function schedulingAlerts(state: DepotState): Alert[] {
  return findConflicts(state).map((c) => ({
    id: schedulingAlertId(c),
    type: "scheduling-conflict",
    severity: c.kind === "truck-double-booked" || c.kind === "crew-double-booked" ? "critical" : "warning",
    target:
      c.kind === "crew-double-booked" || c.kind === "crew-incomplete"
        ? { kind: "crew", id: c.crewId }
        : c.kind === "truck-double-booked"
          ? { kind: "truck", id: c.truckId }
          : { kind: "job", id: c.jobRefs[0] },
    createdAt: state.simTime,
  }));
}

/** The alerts active at the current sim time (PRD §6.5): critical ones first, then the most recent. */
export function deriveAlerts(state: DepotState): Alert[] {
  return [
    ...cutoffAlerts(state),
    ...cutoffMissedAlerts(state),
    ...overweightAlerts(state),
    ...schedulingAlerts(state),
    ...longStorageAlerts(state),
    ...damageAlerts(state),
  ].sort(
    (a, b) => Number(b.severity === "critical") - Number(a.severity === "critical") || b.createdAt - a.createdAt,
  );
}

/** Where an alert can take the user: a place in the 3D world, or the crew board. */
export type AlertTarget = SearchTarget | { kind: "crew-board" };

/**
 * Where clicking an alert takes the user (PRD §6.5): the camera flies to its job's
 * vaults or its container; a scheduling conflict opens the crew board.
 */
export function locateAlert(state: DepotState, alert: Alert): AlertTarget {
  if (alert.type === "scheduling-conflict") return { kind: "crew-board" };
  const { kind, id } = alert.target;
  switch (kind) {
    case "job":
      return locateJob(state, state.jobs.find((j) => j.ref === id)!);
    case "container":
      return locateContainer(state, state.containers.find((c) => c.id === id)!);
    case "truck":
    case "crew":
      throw new Error(`No place in the depot for ${kind} ${id} yet`);
  }
}
