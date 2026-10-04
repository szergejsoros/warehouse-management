import { DAY, WEEK } from "./time";
import type { Container, DepotState, Sailing, SimTime } from "./types";

/** Fictional vessel names (PRD §3). */
export const VESSELS = [
  "Aurelia Star", "Coral Meridian", "Southern Crest", "Ocean Kestrel", "Tasman Pioneer",
  "Botany Trader", "Pacific Lyra", "Endeavour Bay", "Thames Navigator",
];

const CUTOFF_BEFORE_SAILING = 3 * DAY;
const TRANSIT = 45 * DAY;

/** ISO 8601 week number of the week containing `t`. */
function isoWeek(t: SimTime): number {
  const date = new Date(t);
  // The Thursday of t's week decides which year the week belongs to.
  const thursday = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 3 - ((date.getUTCDay() + 6) % 7));
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - yearStart) / WEEK) + 1;
}

/** The weekly London Gateway → Sydney sailing that leaves at `sailsAt`, named after the ISO week it sails in. */
export function weeklySailing(sailsAt: SimTime): Sailing {
  const week = isoWeek(sailsAt);
  const year = String(new Date(sailsAt).getUTCFullYear()).slice(2);
  return {
    id: `S${year}-${week}`,
    vessel: VESSELS[(week * 5) % VESSELS.length],
    voyage: `${week}S`,
    cutoffAt: sailsAt - CUTOFF_BEFORE_SAILING,
    sailsAt,
    etaAt: sailsAt + TRANSIT,
  };
}

/** A 40ft high-cube with 8 vault positions (PRD §3). */
export const container40HC = (id: string, sailingId: string, status: Container["status"]): Container => ({
  id,
  type: "40HC",
  sailingId,
  status,
  positions: 8,
  nominalM3: 56,
  maxPayloadKg: 26_500,
  cutoffMissed: false,
});

const containerNumber = (c: Container) => Number(c.id.slice("GRXU-".length));

/**
 * Opens a new empty 40HC on the weekly sailing after the last one scheduled
 * (PRD §6.3). It takes the number after the highest container still in the
 * bay, skipping numbers already used by containers at sea.
 */
export function openNextContainer(state: DepotState): DepotState {
  const last = state.sailings.reduce((a, b) => (b.sailsAt > a.sailsAt ? b : a));
  const sailing = weeklySailing(last.sailsAt + WEEK);
  const taken = new Set(state.containers.map(containerNumber));
  let number = Math.max(400, ...state.containers.filter((c) => c.status !== "sailed").map(containerNumber)) + 1;
  while (taken.has(number)) number++;
  const container = container40HC(`GRXU-${number}`, sailing.id, "open");
  return { ...state, sailings: [...state.sailings, sailing], containers: [...state.containers, container] };
}
