import { fillStats } from "./consolidation";
import { collectionsProgress } from "./overview";
import { ALL_SLOTS } from "./slots";
import type { Container, DepotState, Sailing } from "./types";

/** Containers on sailings that haven't left yet, earliest sailing first. */
export function upcomingContainers(state: DepotState): { container: Container; sailing: Sailing }[] {
  return state.containers
    .filter((c) => c.status !== "sailed")
    .map((container) => ({ container, sailing: state.sailings.find((s) => s.id === container.sailingId)! }))
    .filter(({ sailing }) => sailing.sailsAt > state.simTime)
    .sort((a, b) => a.sailing.sailsAt - b.sailing.sailsAt);
}

/** The open container on the earliest sailing that hasn't left yet. */
export function nextSailing(state: DepotState): { container: Container; sailing: Sailing } | null {
  return upcomingContainers(state)[0] ?? null;
}

export interface Kpis {
  vaultsInStore: number;
  vaultCapacity: number;
  collectionsThisWeek: number;
  /** See `nextSailing`. */
  nextSailing: { sailingId: string; containerId: string; fillPct: number; cutoffInMs: number } | null;
}

export function deriveKpis(state: DepotState): Kpis {
  const next = nextSailing(state);
  return {
    vaultsInStore: state.vaults.filter((v) => v.location.kind === "slot").length,
    vaultCapacity: ALL_SLOTS.length,
    collectionsThisWeek: collectionsProgress(state).thisWeek,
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
