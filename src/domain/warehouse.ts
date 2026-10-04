import { upcomingContainers } from "./kpis";
import { ALL_SLOTS, RACKS, slotById } from "./slots";
import type { DepotState, JobStatus, RackSlot, SimTime, VaultLocation } from "./types";

/** Rack letter, or "Quarantine" for the floor bays. */
const groupOf = (slot: RackSlot) => (slot.kind === "rack" ? slot.rack : "Quarantine");

export interface OccupancyRow {
  kind: RackSlot["kind"];
  label: string;
  occupied: number;
  capacity: number;
}

/** Occupied vs total positions per rack A–J, then the quarantine bays (Warehouse occupancy card). */
export function rackOccupancy(state: DepotState): OccupancyRow[] {
  const rows = new Map<string, OccupancyRow>([
    ...RACKS.map((label): [string, OccupancyRow] => [label, { kind: "rack", label, occupied: 0, capacity: 0 }]),
    ["Quarantine", { kind: "quarantine", label: "Quarantine", occupied: 0, capacity: 0 }],
  ]);
  for (const slot of ALL_SLOTS) rows.get(groupOf(slot))!.capacity++;
  for (const vault of state.vaults) {
    if (vault.location.kind === "slot") rows.get(groupOf(slotById(vault.location.slotId)!))!.occupied++;
  }
  return [...rows.values()];
}

export interface DockJob {
  ref: string;
  customer: string;
  surveyM3: number;
  vaultCount: number;
  collectedAt: SimTime;
}

/** Collected jobs waiting at the dock to be received, earliest first (Inbound at dock card). */
export function inboundAtDock(state: DepotState): DockJob[] {
  return state.jobs
    .filter((j) => j.status === "collected")
    .map((j) => ({
      ref: j.ref,
      customer: j.customer,
      surveyM3: j.surveyM3,
      vaultCount: j.vaultCount,
      collectedAt: j.collection!.end,
    }))
    .sort((a, b) => a.collectedAt - b.collectedAt);
}

/** How the 3D vaults are coloured (Warehouse preset toggle). */
export type VaultColourMode = "status" | "sailing";

export type VaultTint =
  | "stored"
  | "allocated"
  | "quarantine"
  | "next-sailing"
  | "following-sailing"
  | "third-sailing"
  | "fourth-sailing"
  | "unallocated";

export interface StoredVault {
  id: string;
  jobRef: string;
  slotId: string;
  tint: VaultTint;
  /** Allocated to a container: the vault glows in the racks until it is loaded (PRD §6.3). */
  glow: boolean;
}

const SAILING_TINTS = ["next-sailing", "following-sailing", "third-sailing", "fourth-sailing"] as const;

/** The next four sailings' containers, with the colour their vaults show "by sailing". */
const sailingTints = (state: DepotState) =>
  upcomingContainers(state)
    .slice(0, SAILING_TINTS.length)
    .map(({ container, sailing }, i) => ({ containerId: container.id, sailsAt: sailing.sailsAt, tint: SAILING_TINTS[i] }));

/** Every vault in a rack slot or quarantine bay, with its colour under `mode`. */
export function storedVaults(state: DepotState, mode: VaultColourMode): StoredVault[] {
  const jobs = new Map(state.jobs.map((j) => [j.ref, j]));
  const sailingTint = new Map(sailingTints(state).map((c) => [c.containerId, c.tint]));

  return state.vaults.flatMap((vault) => {
    if (vault.location.kind !== "slot") return [];
    const { slotId } = vault.location;
    const job = jobs.get(vault.jobRef)!;
    const tint: VaultTint =
      mode === "sailing"
        ? ((job.containerId ? sailingTint.get(job.containerId) : undefined) ?? "unallocated")
        : slotById(slotId)!.kind === "quarantine"
          ? "quarantine"
          : job.status === "allocated"
            ? "allocated"
            : "stored";
    return [{ id: vault.id, jobRef: vault.jobRef, slotId, tint, glow: job.status === "allocated" }];
  });
}

export interface LegendEntry {
  tint: VaultTint;
  count: number;
  /** For each of the next four sailings: the container the colour stands for. */
  containerId?: string;
  sailsAt?: SimTime;
}

/** The colour key for `mode`, with how many stored vaults show each colour. */
export function vaultLegend(state: DepotState, mode: VaultColourMode): LegendEntry[] {
  const counts = new Map<VaultTint, number>();
  for (const v of storedVaults(state, mode)) counts.set(v.tint, (counts.get(v.tint) ?? 0) + 1);
  const entry = (tint: VaultTint): LegendEntry => ({ tint, count: counts.get(tint) ?? 0 });

  if (mode === "status") return (["stored", "allocated", "quarantine"] as const).map(entry);
  return [
    ...sailingTints(state).map(({ tint, containerId, sailsAt }) => ({ ...entry(tint), containerId, sailsAt })),
    entry("unallocated"),
  ];
}

export interface VaultCard {
  ref: string;
  customer: string;
  surveyM3: number;
  vaultCount: number;
  status: JobStatus;
  /** Where each of the job's vaults is, in vault order: a slot id, or "GRXU-401 #3". */
  locations: { vaultId: string; label: string }[];
}

/** Where a vault stands: a slot id such as "C-04-2", or "GRXU-401 #3". */
export const locationLabel = (l: VaultLocation) => (l.kind === "slot" ? l.slotId : `${l.containerId} #${l.position}`);

/** The compact job card for a clicked vault, or null if there is no such vault. */
export function inspectVault(state: DepotState, vaultId: string): VaultCard | null {
  const vault = state.vaults.find((v) => v.id === vaultId);
  if (!vault) return null;
  const job = state.jobs.find((j) => j.ref === vault.jobRef)!;
  return {
    ref: job.ref,
    customer: job.customer,
    surveyM3: job.surveyM3,
    vaultCount: job.vaultCount,
    status: job.status,
    locations: state.vaults
      .filter((v) => v.jobRef === job.ref)
      .map((v) => ({ vaultId: v.id, label: locationLabel(v.location) })),
  };
}
