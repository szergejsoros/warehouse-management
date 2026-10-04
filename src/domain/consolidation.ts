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

export interface PositionedVault {
  vaultId: string;
  jobRef: string;
  /** Loaded vaults stand in the container; planned ones are allocated but still in the racks. */
  state: "loaded" | "planned";
}

/**
 * What stands at each of a container's vault positions, position 1 first; null
 * is an empty position. Loaded vaults keep their own position, allocated vaults
 * still in store fill the free ones in order, so the 3D bay can preview a load.
 */
export function containerPositions(state: DepotState, containerId: string): (PositionedVault | null)[] {
  const container = state.containers.find((c) => c.id === containerId);
  if (!container) throw new Error(`Unknown container ${containerId}`);
  const positions: (PositionedVault | null)[] = Array(container.positions).fill(null);
  const allocated = new Set(state.jobs.filter((j) => j.containerId === containerId).map((j) => j.ref));

  const planned: PositionedVault[] = [];
  for (const vault of state.vaults) {
    const { location } = vault;
    if (location.kind === "container" && location.containerId === containerId) {
      positions[location.position - 1] = { vaultId: vault.id, jobRef: vault.jobRef, state: "loaded" };
    } else if (location.kind === "slot" && allocated.has(vault.jobRef)) {
      planned.push({ vaultId: vault.id, jobRef: vault.jobRef, state: "planned" });
    }
  }
  for (let i = 0; i < positions.length && planned.length > 0; i++) {
    if (!positions[i]) positions[i] = planned.shift()!;
  }
  return positions;
}
