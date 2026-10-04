import { isQuarantine } from "./receiving";
import { DAY } from "./time";
import type { Container, DepotState, Job, SimTime } from "./types";

export interface FillStats {
  cargoM3: number;
  /** Cargo m³ ÷ nominal capacity, as a percentage (PRD §3 fill rule). */
  fillPct: number;
  grossKg: number;
  positionsUsed: number;
}

/** What is allocated to, loaded in, or sailing in a container. */
export function fillStats(state: DepotState, containerId: string): FillStats {
  const container = containerById(state, containerId);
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

/** Whether a container's vaults weigh more than its max payload (overweight alert, PRD §6.5). */
export const isOverweight = (container: Container, fill: FillStats) => fill.grossKg > container.maxPayloadKg;

function containerById(state: DepotState, containerId: string): Container {
  const container = state.containers.find((c) => c.id === containerId);
  if (!container) throw new Error(`Unknown container ${containerId}`);
  return container;
}

/** A job as the Load Planner lists it: what it takes up in a container. */
export interface JobLoad {
  ref: string;
  customer: string;
  receivedAt: SimTime;
  daysInStore: number;
  cargoM3: number;
  grossKg: number;
  vaultCount: number;
}

function jobLoad(state: DepotState, job: Job): JobLoad {
  const vaults = state.vaults.filter((v) => v.jobRef === job.ref);
  return {
    ref: job.ref,
    customer: job.customer,
    receivedAt: job.receivedAt!,
    daysInStore: Math.floor((state.simTime - job.receivedAt!) / DAY),
    cargoM3: vaults.reduce((n, v) => n + v.cargoM3, 0),
    grossKg: vaults.reduce((n, v) => n + v.grossKg, 0),
    vaultCount: vaults.length,
  };
}

/** A job is ready to ship once it is in the warehouse, unallocated, with none of its goods held in quarantine. */
function isReady(state: DepotState, job: Job): boolean {
  return (
    job.status === "in-warehouse" &&
    !state.vaults.some((v) => v.jobRef === job.ref && v.location.kind === "slot" && isQuarantine(v.location.slotId))
  );
}

/** How the "Ready jobs in store" list is sorted: longest in storage first, or largest first. */
export type ReadySort = "days" | "m3";

/** The jobs that can be allocated to a container (Load Planner, PRD §6.3). */
export function readyJobs(state: DepotState, sort: ReadySort = "days"): JobLoad[] {
  const loads = state.jobs.filter((j) => isReady(state, j)).map((j) => jobLoad(state, j));
  return loads.sort((a, b) => (sort === "m3" ? b.cargoM3 - a.cargoM3 : 0) || a.receivedAt - b.receivedAt);
}

/** The jobs allocated to, loaded in or sailing in a container, in the order they were received. */
export function containerJobs(state: DepotState, containerId: string): JobLoad[] {
  return state.jobs
    .filter((j) => j.containerId === containerId)
    .map((j) => jobLoad(state, j))
    .sort((a, b) => a.receivedAt - b.receivedAt);
}

/** Whether a job fits whole in what is left of a container's m³, positions and payload. */
const fitsIn = (container: Container, fill: FillStats, load: JobLoad) =>
  fill.cargoM3 + load.cargoM3 <= container.nominalM3 &&
  fill.positionsUsed + load.vaultCount <= container.positions &&
  fill.grossKg + load.grossKg <= container.maxPayloadKg;

const withLoad = (fill: FillStats, load: JobLoad, container: Container): FillStats => {
  const cargoM3 = fill.cargoM3 + load.cargoM3;
  return {
    cargoM3,
    fillPct: (cargoM3 / container.nominalM3) * 100,
    grossKg: fill.grossKg + load.grossKg,
    positionsUsed: fill.positionsUsed + load.vaultCount,
  };
};

const setAllocation = (state: DepotState, refs: Set<string>, containerId: string | null): DepotState => ({
  ...state,
  jobs: state.jobs.map((j) =>
    refs.has(j.ref) ? { ...j, containerId, status: containerId ? ("allocated" as const) : ("in-warehouse" as const) } : j,
  ),
});

function openContainer(state: DepotState, containerId: string): Container {
  const container = containerById(state, containerId);
  if (container.status !== "open") throw new Error(`${containerId} is ${container.status}`);
  return container;
}

/** An open container that can still take jobs: once it has missed its cut-off it can't be sealed, so it takes no more. */
function plannableContainer(state: DepotState, containerId: string): Container {
  const container = openContainer(state, containerId);
  if (container.cutoffMissed) throw new Error(`${containerId} missed its cut-off`);
  return container;
}

/**
 * Suggest load (PRD §6.3): tops an open container up with ready jobs, oldest in
 * storage first. Each job goes in whole if it still fits the container's m³,
 * vault positions and max payload, otherwise it is skipped for the next one.
 * What is already allocated stays.
 */
export function suggestLoad(state: DepotState, containerId: string): DepotState {
  const container = plannableContainer(state, containerId);
  let fill = fillStats(state, containerId);
  const picked = new Set<string>();
  for (const load of readyJobs(state)) {
    if (!fitsIn(container, fill, load)) continue;
    fill = withLoad(fill, load, container);
    picked.add(load.ref);
  }
  return setAllocation(state, picked, containerId);
}

function jobByRef(state: DepotState, jobRef: string): Job {
  const job = state.jobs.find((j) => j.ref === jobRef);
  if (!job) throw new Error(`Unknown job ${jobRef}`);
  return job;
}

/**
 * Allocates a ready job to an open container that hasn't missed its cut-off, or moves an allocated one from the
 * other container (Load Planner drag-and-drop). The job must fit the free vault
 * positions; it may take the container over its max payload, which raises an
 * overweight alert.
 */
export function allocateJob(state: DepotState, jobRef: string, containerId: string): DepotState {
  const job = jobByRef(state, jobRef);
  const container = plannableContainer(state, containerId);
  if (job.containerId === containerId) return state;
  const movable = isReady(state, job) || (job.status === "allocated" && containerById(state, job.containerId!).status === "open");
  if (!movable) throw new Error(`${jobRef} can't be allocated`);
  const load = jobLoad(state, job);
  if (fillStats(state, containerId).positionsUsed + load.vaultCount > container.positions) {
    throw new Error(`${containerId} has no room for ${load.vaultCount} more vaults`);
  }
  return setAllocation(state, new Set([jobRef]), containerId);
}

/** Takes an allocated job out of its (open) container, back to the ready jobs in store. */
export function releaseJob(state: DepotState, jobRef: string): DepotState {
  const job = jobByRef(state, jobRef);
  if (job.status !== "allocated") throw new Error(`${jobRef} isn't allocated`);
  openContainer(state, job.containerId!);
  return setAllocation(state, new Set([jobRef]), null);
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
  const container = containerById(state, containerId);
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

/**
 * Why a container can't be loaded and sealed yet, or null if it can: it must be
 * open, before its sailing's cut-off, with something allocated, within its max payload.
 */
export function sealBlocker(state: DepotState, containerId: string): string | null {
  const container = containerById(state, containerId);
  if (container.status !== "open") return `${containerId} is ${container.status}`;
  const sailing = state.sailings.find((s) => s.id === container.sailingId)!;
  if (state.simTime >= sailing.cutoffAt) return `${sailing.id}'s cut-off has passed`;
  const fill = fillStats(state, containerId);
  if (fill.positionsUsed === 0) return `nothing is allocated to ${containerId}`;
  if (isOverweight(container, fill)) return `${containerId} is over its max payload`;
  return null;
}

/**
 * Load & seal (PRD §6.3): the forklift moves every allocated vault from the
 * racks to the position `containerPositions` planned for it, freeing its slot.
 * The jobs and the container become Loaded, and the plan is frozen.
 */
export function loadAndSeal(state: DepotState, containerId: string): DepotState {
  const blocker = sealBlocker(state, containerId);
  if (blocker) throw new Error(blocker);
  const position = new Map(
    containerPositions(state, containerId).flatMap((p, i) => (p?.state === "planned" ? [[p.vaultId, i + 1] as const] : [])),
  );
  return {
    ...state,
    vaults: state.vaults.map((v) =>
      position.has(v.id) ? { ...v, location: { kind: "container", containerId, position: position.get(v.id)! } } : v,
    ),
    jobs: state.jobs.map((j) => (j.containerId === containerId ? { ...j, status: "loaded" } : j)),
    containers: state.containers.map((c) => (c.id === containerId ? { ...c, status: "loaded" } : c)),
  };
}
