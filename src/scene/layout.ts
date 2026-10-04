import { BAYS_PER_RACK, LEVELS_PER_BAY, RACKS, slotById } from "@/domain/slots";

/**
 * Where things stand in the 3D world. Units are metres; x runs along the depot
 * front towards the yard, z runs from the back wall towards the road, y is up.
 * The depot floor is y = 0 and its back-left inside corner is the origin.
 */
export type Vec3 = [x: number, y: number, z: number];

export const DEPOT = { width: 36, depth: 28, wallHeight: 7, cutHeight: 1.6, wallThickness: 0.6 };

/** A wooden storage vault, drawn smaller than life so the racks read at a glance. */
export const VAULT_SIZE = { width: 1.8, height: 0.95, depth: 1.0 };

const BAY_WIDTH = 2;
const FIRST_BEAM = 0.25;
const LEVEL_HEIGHT = 1.1;

/** Racks A–J run along x, one behind another from the back wall. */
export const RACK = {
  /** x of bay 1's left edge. */
  startX: 4,
  bayWidth: BAY_WIDTH,
  depth: 1.1,
  /** Height of level 1's beam above the floor. */
  firstBeam: FIRST_BEAM,
  levelHeight: LEVEL_HEIGHT,
  /** z of rack A's centre line, and the spacing between racks. */
  firstZ: 2.5,
  pitch: 2.3,
  length: BAYS_PER_RACK * BAY_WIDTH,
  /** Uprights stand a little above the top level's vaults. */
  height: FIRST_BEAM + LEVELS_PER_BAY * LEVEL_HEIGHT + 0.2,
};

/** Floor quarantine bays: a painted row between rack J and the front wall, lined up with bay 1. */
export const QUARANTINE = { startX: RACK.startX, pitch: 2.4, z: 26 };

export const rackCentreZ = (rackIndex: number) => RACK.firstZ + rackIndex * RACK.pitch;

/** Height of the beam a level's vaults sit on. */
export const beamHeight = (level: number) => RACK.firstBeam + (level - 1) * RACK.levelHeight;

/** Centre of the vault standing in `slotId`. */
export function slotPosition(slotId: string): Vec3 {
  const slot = slotById(slotId);
  if (!slot) throw new Error(`Unknown slot ${slotId}`);
  if (slot.kind === "quarantine") {
    return [QUARANTINE.startX + (slot.bay - 0.5) * QUARANTINE.pitch, VAULT_SIZE.height / 2, QUARANTINE.z];
  }
  return [
    RACK.startX + (slot.bay - 0.5) * RACK.bayWidth,
    beamHeight(slot.level) + VAULT_SIZE.height / 2,
    rackCentreZ(RACKS.indexOf(slot.rack)),
  ];
}
