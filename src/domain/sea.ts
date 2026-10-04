import type { DepotState, SimTime } from "./types";

export interface Voyage {
  containerId: string;
  vessel: string;
  voyage: string;
  sailsAt: SimTime;
  etaAt: SimTime;
  /** Share of the transit sailed so far, 0–1. */
  progress: number;
}

/** Sailed containers still at sea, nearest arrival first (Sea tracking). */
export function onTheWater(state: DepotState): Voyage[] {
  return state.containers
    .filter((c) => c.status === "sailed")
    .map((c) => {
      const sailing = state.sailings.find((s) => s.id === c.sailingId)!;
      return {
        containerId: c.id,
        vessel: sailing.vessel,
        voyage: sailing.voyage,
        sailsAt: sailing.sailsAt,
        etaAt: sailing.etaAt,
        progress: (state.simTime - sailing.sailsAt) / (sailing.etaAt - sailing.sailsAt),
      };
    })
    .filter((v) => v.progress >= 0 && v.progress < 1)
    .sort((a, b) => a.etaAt - b.etaAt);
}
