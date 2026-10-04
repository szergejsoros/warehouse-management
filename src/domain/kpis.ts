import { fillStats } from "./consolidation";
import { ALL_SLOTS } from "./slots";
import { DAY } from "./time";
import type { DepotState, SimTime } from "./types";

/** Midnight on the Monday of the week containing `t`. */
export function weekStartOf(t: SimTime): SimTime {
  const midnight = t - (t % DAY);
  const daysSinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  return midnight - daysSinceMonday * DAY;
}

export interface Kpis {
  vaultsInStore: number;
  vaultCapacity: number;
  collectionsThisWeek: number;
  /** The open container on the earliest sailing that hasn't left yet. */
  nextSailing: { sailingId: string; containerId: string; fillPct: number; cutoffInMs: number } | null;
}

export function deriveKpis(state: DepotState): Kpis {
  const weekStart = weekStartOf(state.simTime);
  const weekEnd = weekStart + 7 * DAY;

  const upcoming = state.containers
    .filter((c) => c.status !== "sailed")
    .map((container) => ({ container, sailing: state.sailings.find((s) => s.id === container.sailingId)! }))
    .filter(({ sailing }) => sailing.sailsAt > state.simTime)
    .sort((a, b) => a.sailing.sailsAt - b.sailing.sailsAt);
  const next = upcoming[0];

  return {
    vaultsInStore: state.vaults.filter((v) => v.location.kind === "slot").length,
    vaultCapacity: ALL_SLOTS.length,
    collectionsThisWeek: state.jobs.filter(
      (j) => j.collection && j.collection.start >= weekStart && j.collection.start < weekEnd,
    ).length,
    nextSailing: next
      ? {
          sailingId: next.sailing.id,
          containerId: next.container.id,
          fillPct: fillStats(state, next.container.id).fillPct,
          cutoffInMs: next.sailing.cutoffAt - state.simTime,
        }
      : null,
  };
}
