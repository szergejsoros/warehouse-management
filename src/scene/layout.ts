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

/** A patch of ground on the floor plan, from (x0, z0) to (x1, z1). */
export interface Footprint {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** The plate the whole campus stands on: depot, yard, container bay and the road. */
export const SITE: Footprint = { x0: -8, z0: -8, x1: 76, z1: 58 };

const DOCK_DEPTH = 3;
const DOCK_WIDTH = 4;
const yardWall = DEPOT.width + DEPOT.wallThickness;

/** The two loading docks: raised aprons against the depot's yard-side wall. */
export const DOCKS: Footprint[] = [9, 17].map((z) => ({
  x0: yardWall,
  z0: z - DOCK_WIDTH / 2,
  x1: yardWall + DOCK_DEPTH,
  z1: z + DOCK_WIDTH / 2,
}));

const BAY_LENGTH = 12;
const BAY_WIDTH_PARKING = 3.6;

/** Truck parking bays, one per truck in fleet order, nose towards +x. */
export const PARKING: Footprint[] = [3, 7.5, 12, 16.5].map((z) => ({
  x0: 48,
  z0: z - BAY_WIDTH_PARKING / 2,
  x1: 48 + BAY_LENGTH,
  z1: z + BAY_WIDTH_PARKING / 2,
}));

/** Outside of a 40ft high-cube container (metres). */
export const CONTAINER = { length: 12.2, width: 2.44, height: 2.9, floor: 0.15 };

/** Centres (x, z) of the bay's two container spots: the next sailing's, then the following one's. */
export const CONTAINER_SPOTS: [x: number, z: number][] = [
  [56, 31],
  [56, 37],
];

/** Ground under the container on `spot`. Its doors open at the x0 end, facing the depot. */
export function containerFootprint(spot: number): Footprint {
  const [x, z] = CONTAINER_SPOTS[spot];
  return {
    x0: x - CONTAINER.length / 2,
    z0: z - CONTAINER.width / 2,
    x1: x + CONTAINER.length / 2,
    z1: z + CONTAINER.width / 2,
  };
}

const POSITION_PITCH = 1.4;

/** Centre of the vault at `position` (1–8) inside the container on `spot`, from the doors inwards. */
export function containerVaultPosition(spot: number, position: number): Vec3 {
  const { x0 } = containerFootprint(spot);
  const [, z] = CONTAINER_SPOTS[spot];
  return [x0 + 1 + (position - 1) * POSITION_PITCH, CONTAINER.floor + VAULT_SIZE.height / 2, z];
}

/** The road along the front of the site, and the yard gate onto it. */
export const ROAD = { z0: 49, z1: 56 };
export const FENCE_Z = 46;
export const GATE: Footprint = { x0: 64, z0: FENCE_Z - 1, x1: 72, z1: FENCE_Z + 1 };

/** Tree positions (x, z): a row along the depot front, and a screen down the yard's far edge. */
export const TREES: [x: number, z: number][] = [
  ...[2, 9, 16, 23, 30].map((x): [number, number] => [x, 42]),
  [-4, 44],
  [42, 42],
  ...[4, 12, 20, 28, 36].map((z): [number, number] => [72, z]),
];
