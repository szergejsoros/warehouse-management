import type { DepotState } from "./types";

export interface FillStats {
  cargoM3: number;
  /** Cargo m³ ÷ nominal capacity, as a percentage (PRD §3 fill rule). */
  fillPct: number;
  grossKg: number;
  positionsUsed: number;
}

/** What is allocated to, loaded in, or sailing in a container. */
export function fillStats(state: DepotState, containerId: string): FillStats {
  const container = state.containers.find((c) => c.id === containerId);
  if (!container) throw new Error(`Unknown container ${containerId}`);
  const jobRefs = new Set(state.jobs.filter((j) => j.containerId === containerId).map((j) => j.ref));
  const vaults = state.vaults.filter((v) => jobRefs.has(v.jobRef));
  const cargoM3 = vaults.reduce((n, v) => n + v.cargoM3, 0);
  return {
    cargoM3,
    fillPct: (cargoM3 / container.nominalM3) * 100,
    grossKg: vaults.reduce((n, v) => n + v.grossKg, 0),
    positionsUsed: vaults.length,
  };
}
