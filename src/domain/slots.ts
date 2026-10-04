import type { RackLetter, RackSlot } from "./types";

export const RACKS: RackLetter[] = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
export const BAYS_PER_RACK = 13;
export const LEVELS_PER_BAY = 3;
export const QUARANTINE_BAYS = 10;

const pad = (n: number) => String(n).padStart(2, "0");

export const rackSlotId = (rack: RackLetter, bay: number, level: number) => `${rack}-${pad(bay)}-${level}`;
export const quarantineSlotId = (bay: number) => `Q-${pad(bay)}`;

/** Every storage position in the depot: 390 rack slots, then 10 floor quarantine bays (PRD §3). */
export const ALL_SLOTS: readonly RackSlot[] = [
  ...RACKS.flatMap((rack) =>
    Array.from({ length: BAYS_PER_RACK }, (_, b) =>
      Array.from({ length: LEVELS_PER_BAY }, (_, l): RackSlot => ({
        id: rackSlotId(rack, b + 1, l + 1),
        kind: "rack",
        rack,
        bay: b + 1,
        level: l + 1,
      })),
    ).flat(),
  ),
  ...Array.from({ length: QUARANTINE_BAYS }, (_, q): RackSlot => ({
    id: quarantineSlotId(q + 1),
    kind: "quarantine",
    bay: q + 1,
  })),
];

const SLOTS_BY_ID = new Map(ALL_SLOTS.map((s) => [s.id, s]));

/** The slot with this id, or undefined if there is none. */
export const slotById = (id: string): RackSlot | undefined => SLOTS_BY_ID.get(id);
