import { ALL_SLOTS, RACKS, slotById } from "./slots";
import type { DepotState, Job, RackSlot, Vault } from "./types";

type RackPosition = Extract<RackSlot, { kind: "rack" }>;

/**
 * Rack slots from nearest the dock outwards (PRD §6.2): receiving works from
 * rack A back, from the bay at the yard end of each rack (bay 13, by the
 * docks) inwards, and fills a bay from the floor beam up.
 */
const BY_PROXIMITY: readonly RackPosition[] = ALL_SLOTS.filter((s): s is RackPosition => s.kind === "rack").sort(
  (a, b) => RACKS.indexOf(a.rack) - RACKS.indexOf(b.rack) || b.bay - a.bay || a.level - b.level,
);

/** Slots a vault stands in. */
const occupiedSlots = (state: DepotState) =>
  new Set(state.vaults.flatMap((v) => (v.location.kind === "slot" ? [v.location.slotId] : [])));

/** Up to `count` free rack slots nearest the dock, nearest first; `taken` are held for other vaults. */
export function nearestFreeSlots(state: DepotState, count: number, taken: Iterable<string> = []): string[] {
  const unavailable = new Set([...occupiedSlots(state), ...taken]);
  return BY_PROXIMITY.filter((s) => !unavailable.has(s.id))
    .slice(0, count)
    .map((s) => s.id);
}

/** What the Receive flow will do with a collected job (PRD §6.2). */
export interface ReceivingPlan {
  jobRef: string;
  /** Where each vault goes, in vault order: a rack slot, or a floor quarantine bay. */
  slots: string[];
  /** Damage or exception noted at receiving; empty for none. */
  note: string;
}

/** A collected job waiting at the dock, or an error. */
function dockJob(state: DepotState, jobRef: string) {
  const job = state.jobs.find((j) => j.ref === jobRef);
  if (!job) throw new Error(`No job ${jobRef}`);
  if (job.status !== "collected") throw new Error(`${jobRef} is not waiting at the dock`);
  return job;
}

/** The Receive flow's starting point: the survey's vault count in the nearest free rack slots. */
export function planReceiving(state: DepotState, jobRef: string): ReceivingPlan {
  const job = dockJob(state, jobRef);
  return { jobRef, slots: nearestFreeSlots(state, job.vaultCount), note: "" };
}

/** A vault holds up to 7 m³ of cargo (PRD §3). */
export const VAULT_CARGO_M3 = 7;
/** A job never needs more vaults than a container has positions. */
export const MAX_VAULTS = 8;

/** The vault counts receiving accepts for a job: enough for its survey, at most a container's worth. */
export function vaultCountRange(state: DepotState, jobRef: string): { min: number; max: number } {
  const job = dockJob(state, jobRef);
  return { min: Math.min(MAX_VAULTS, Math.ceil(job.surveyM3 / VAULT_CARGO_M3)), max: MAX_VAULTS };
}

/** Confirms a different vault count: extra vaults go to the nearest free slots, fewer drop the last ones. */
export function setVaultCount(state: DepotState, plan: ReceivingPlan, count: number): ReceivingPlan {
  const { min, max } = vaultCountRange(state, plan.jobRef);
  const target = Math.min(max, Math.max(min, Math.round(count)));
  const kept = plan.slots.slice(0, target);
  return { ...plan, slots: [...kept, ...nearestFreeSlots(state, target - kept.length, kept)] };
}

/** The plan's vault `vault` (0-based), or an error. */
function checkVault(plan: ReceivingPlan, vault: number) {
  if (!Number.isInteger(vault) || vault < 0 || vault >= plan.slots.length) {
    throw new RangeError(`No vault ${vault + 1} in the plan for ${plan.jobRef}`);
  }
}

/**
 * Re-assigns a vault to an empty rack slot clicked in 3D. A slot planned for
 * another of the job's vaults swaps the two; an occupied slot can't be picked.
 */
export function pickSlot(state: DepotState, plan: ReceivingPlan, vault: number, slotId: string): ReceivingPlan {
  checkVault(plan, vault);
  if (slotById(slotId)?.kind !== "rack") throw new Error(`${slotId} is not a rack slot`);
  if (occupiedSlots(state).has(slotId)) throw new Error(`${slotId} is occupied`);
  const slots = [...plan.slots];
  const other = slots.indexOf(slotId);
  if (other >= 0) slots[other] = slots[vault];
  slots[vault] = slotId;
  return { ...plan, slots };
}

/** Whether `slotId` is a floor quarantine bay. */
export const isQuarantine = (slotId: string) => slotById(slotId)?.kind === "quarantine";

/** Whether the plan notes damage or an exception. */
export const hasNote = (plan: ReceivingPlan) => plan.note.trim() !== "";

/** Moves one vault: to the first free quarantine bay, or back to the nearest free rack slot. */
function moveVault(state: DepotState, slots: string[], vault: number, quarantine: boolean): string[] {
  const held = slots.filter((_, i) => i !== vault);
  const unavailable = new Set([...occupiedSlots(state), ...held]);
  const slot = quarantine
    ? ALL_SLOTS.find((s) => s.kind === "quarantine" && !unavailable.has(s.id))?.id
    : nearestFreeSlots(state, 1, held)[0];
  if (!slot) throw new Error(quarantine ? "Every quarantine bay is occupied" : "Every rack slot is occupied");
  return slots.map((s, i) => (i === vault ? slot : s));
}

/** Records a damage or exception note; clearing it brings any quarantined vaults back to the racks. */
export function setNote(state: DepotState, plan: ReceivingPlan, note: string): ReceivingPlan {
  const next = { ...plan, note };
  if (hasNote(next)) return next;
  return {
    ...next,
    slots: plan.slots.reduce((slots, slot, i) => (isQuarantine(slot) ? moveVault(state, slots, i, false) : slots), plan.slots),
  };
}

/** Routes a vault to a floor quarantine bay (only with damage noted), or back to the racks. */
export function quarantineVault(state: DepotState, plan: ReceivingPlan, vault: number, on: boolean): ReceivingPlan {
  checkVault(plan, vault);
  if (on && !hasNote(plan)) throw new Error("Note the damage before quarantining a vault");
  if (isQuarantine(plan.slots[vault]) === on) return plan;
  return { ...plan, slots: moveVault(state, plan.slots, vault, on) };
}

/** An empty vault's own weight, on top of the goods packed in it. */
const VAULT_TARE_KG = 180;
/** A packed vault weighs 400–900 kg gross (PRD §3). */
const GROSS_KG = { min: 400, max: 900 };

/** The job's vaults as packed at the dock: the survey's volume and weight shared out evenly, to 0.1 m³. */
function packVaults(job: Job, slots: string[]): Vault[] {
  const tenths = Math.round(job.surveyM3 * 10);
  return slots.map((slotId, i) => {
    const cargoM3 = (Math.floor(tenths / slots.length) + (i < tenths % slots.length ? 1 : 0)) / 10;
    const goodsKg = (job.estWeightKg * cargoM3) / job.surveyM3;
    return {
      id: `${job.ref}-V${i + 1}`,
      jobRef: job.ref,
      location: { kind: "slot", slotId },
      cargoM3,
      grossKg: Math.min(GROSS_KG.max, Math.max(GROSS_KG.min, Math.round(goodsKg + VAULT_TARE_KG))),
    };
  });
}

/**
 * Receives a collected job (PRD §6.2): its vaults go into the planned slots,
 * the job becomes In warehouse, and a note marks it damaged, raising a damage
 * alert. Refuses a plan that no longer fits the depot.
 */
export function receiveJob(state: DepotState, plan: ReceivingPlan): DepotState {
  const job = dockJob(state, plan.jobRef);
  const { min, max } = vaultCountRange(state, plan.jobRef);
  const { slots } = plan;
  if (slots.length < min || slots.length > max) throw new RangeError(`${job.ref} needs ${min}–${max} vaults`);
  if (new Set(slots).size !== slots.length) throw new Error("Two vaults can't share a slot");
  const occupied = occupiedSlots(state);
  for (const slotId of slots) {
    if (!slotById(slotId)) throw new Error(`No slot ${slotId}`);
    if (occupied.has(slotId)) throw new Error(`${slotId} is occupied`);
    if (isQuarantine(slotId) && !hasNote(plan)) throw new Error("Note the damage before quarantining a vault");
  }

  const note = plan.note.trim();
  const received: Job = {
    ...job,
    status: "in-warehouse",
    vaultCount: slots.length,
    receivedAt: state.simTime,
    notes: note ? [...job.notes, note] : job.notes,
    damage: job.damage || note !== "",
  };
  return {
    ...state,
    jobs: state.jobs.map((j) => (j.ref === job.ref ? received : j)),
    vaults: [...state.vaults, ...packVaults(job, slots)],
  };
}
