import { fillStats } from "./consolidation";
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

/** The alerts active at the current sim time (PRD §6.5): critical ones first, then the most recent. */
export function deriveAlerts(state: DepotState): Alert[] {
  return [...cutoffAlerts(state), ...longStorageAlerts(state), ...damageAlerts(state)].sort(
    (a, b) => Number(b.severity === "critical") - Number(a.severity === "critical") || b.createdAt - a.createdAt,
  );
}

/** Where clicking an alert takes the user: the camera flies to its job's vaults or its container (PRD §6.5). */
export function locateAlert(state: DepotState, alert: Alert): SearchTarget {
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
