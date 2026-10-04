import type { TruckPhase } from "@/domain/fleet";
import type { Truck } from "@/domain/types";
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
/** Height of a loading dock's raised apron. */
export const DOCK_HEIGHT = 1.2;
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

/** The aisle in front of rack `rackIndex`, between it and the next rack (or the quarantine row). */
const aisleZ = (rackIndex: number) => rackCentreZ(rackIndex) + RACK.pitch / 2;
/** Where received vaults come down off the dock, just inside its door and clear of the rack ends. */
const RECEIVING_X = DEPOT.width - 2;

/**
 * The way a received vault is carried from `dock` (1-based) to `slotId`: off
 * the apron in at the door, down the clear floor past the rack ends, along
 * the aisle in front of its rack, up to its level and in. Quarantine bays are
 * reached along the aisle in front of rack J.
 */
export function receivingPath(dock: number, slotId: string): Vec3[] {
  const slot = slotById(slotId);
  if (!slot) throw new Error(`Unknown slot ${slotId}`);
  const { x0, x1, z0, z1 } = DOCKS[dock - 1];
  const doorZ = (z0 + z1) / 2;
  const [x, y, z] = slotPosition(slotId);
  const aisle = aisleZ(slot.kind === "rack" ? RACKS.indexOf(slot.rack) : RACKS.length - 1);
  const floor = VAULT_SIZE.height / 2;
  const path: Vec3[] = [
    [(x0 + x1) / 2, DOCK_HEIGHT + floor, doorZ],
    [RECEIVING_X, floor, doorZ],
    [RECEIVING_X, floor, aisle],
    [x, floor, aisle],
    [x, y, aisle],
    [x, y, z],
  ];
  // A floor bay needs no lift: drop the zero-length leg.
  return path.filter((p, i) => i === 0 || p.some((v, k) => v !== path[i - 1][k]));
}

/** The point a share `t` (0–1) of the way along `path` by length; before or past it, its first or last point. */
export function pointAlong(path: Vec3[], t: number): Vec3 {
  const legs = path.slice(1).map((b, i) => Math.hypot(...b.map((v, k) => v - path[i][k])));
  let rest = Math.min(Math.max(t, 0), 1) * legs.reduce((sum, l) => sum + l, 0);
  for (let i = 0; i < legs.length; i++) {
    if (rest <= legs[i] && legs[i] > 0) {
      const [a, b] = [path[i], path[i + 1]];
      return a.map((v, k) => v + (b[k] - v) * (rest / legs[i])) as Vec3;
    }
    rest -= legs[i];
  }
  return path[path.length - 1];
}

/** Outside of a 40ft high-cube container (metres). */
export const CONTAINER = { length: 12.2, width: 2.44, height: 2.9, floor: 0.15 };

/** Centres (x, z) of the bay's four container spots, the next sailing's first. */
export const CONTAINER_SPOTS: [x: number, z: number][] = [27, 31.5, 36, 40.5].map((z): [number, number] => [56, z]);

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

/**
 * The Thames beyond the road: the site plate's edge is the quay, the water
 * a little below it. Ships sail it from the London end (x0) out to sea (x1).
 */
export const RIVER = { x0: -40, z0: SITE.z1, x1: 130, z1: 92, level: -1 };

/** A feeder ship's hull, bow to stern and beam. */
export const SHIP = { length: 22, beam: 5.6 };

/** The two fairway lanes down the river; ships on alternate weekly sailings take alternate lanes. */
const SHIP_LANES_Z = [70, 81];
/** Where a ship's centre is at the start and the end of its voyage: the stretch of river in the Sea tracking shot. */
const SHIP_RUN = { from: -6, to: 108 };

/**
 * Where a ship stands on the river after sailing `progress` (0–1) of its
 * voyage, in `lane` (0 or 1): along the fairway by progress, bow downstream
 * (heading 0, towards +x). The river is a stand-in for the whole passage.
 */
export function shipPose(progress: number, lane: number): { position: Vec3; heading: number } {
  const t = Math.min(Math.max(progress, 0), 1);
  return {
    position: [SHIP_RUN.from + (SHIP_RUN.to - SHIP_RUN.from) * t, RIVER.level, SHIP_LANES_Z[lane % SHIP_LANES_Z.length]],
    heading: 0,
  };
}

/** Tree positions (x, z): a row along the depot front, and a screen down the yard's far edge. */
export const TREES: [x: number, z: number][] = [
  ...[2, 9, 16, 23, 30].map((x): [number, number] => [x, 42]),
  [-4, 44],
  [42, 42],
  ...[4, 12, 20, 28, 36].map((z): [number, number] => [72, z]),
];

/** Length of each kind of truck, bumper to bumper. */
export const TRUCK_LENGTH: Record<Truck["kind"], number> = { "7.5t": 8, "18t": 10 };
export const TRUCK_WIDTH = 2.4;

/** Where a truck stands, which way its cab points (radians about y; 0 = +x) and whether it is on the scene. */
export interface TruckPose {
  position: Vec3;
  heading: number;
  visible: boolean;
}

type Point = [x: number, z: number];

const GATE_X = (GATE.x0 + GATE.x1) / 2;
/** UK traffic keeps left: eastbound (out) in the lane nearer the yard, westbound (back) in the far one. */
const LANE_OUT = ROAD.z0 + (ROAD.z1 - ROAD.z0) / 4;
const LANE_IN = ROAD.z1 - (ROAD.z1 - ROAD.z0) / 4;
/** Off the end of the site plate, where trucks leave and rejoin the scene. */
const OFF_SITE_X = SITE.x1 + 14;
/** The yard aisle between the parking bays and the container bay. */
const AISLE_Z = 22;

const footCentre = (f: Footprint): Point => [(f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2];

/** Centre of a truck backed onto `dock` (1-based), its rear against the apron. */
const dockStop = (dock: number, kind: Truck["kind"]): Point => [
  DOCKS[dock - 1].x1 + TRUCK_LENGTH[kind] / 2,
  footCentre(DOCKS[dock - 1])[1],
];

const distance = ([ax, az]: Point, [bx, bz]: Point) => Math.hypot(bx - ax, bz - az);

/** Heading of a truck driving forwards from `a` to `b`. */
const headingAlong = ([ax, az]: Point, [bx, bz]: Point) => Math.atan2(-(bz - az), bx - ax);

/** Turns from `a` towards `b` the short way round. */
function lerpAngle(a: number, b: number, t: number) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

/** Metres at either end of a leg over which a truck swings round from or to its parked heading. */
const SETTLE = 6;

const routeLength = (route: Point[]) =>
  route.slice(1).reduce((sum, b, i) => sum + distance(route[i], b), 0);

/**
 * Where a truck is after driving `travelled` metres along `route`, forwards.
 * Starting or ending parked, it swings round from or to heading 0 over the
 * first or last few metres. Before the start or past the end it is off the scene.
 */
function along(route: Point[], travelled: number, parkedAt: { start?: boolean; end?: boolean } = {}): TruckPose {
  const total = routeLength(route);
  const d = Math.min(Math.max(travelled, 0), total);
  let rest = d;
  let i = 0;
  for (; i < route.length - 2; i++) {
    const length = distance(route[i], route[i + 1]);
    if (rest < length) break;
    rest -= length;
  }
  const [a, b] = [route[i], route[i + 1]];
  const t = d >= total ? 1 : rest / distance(a, b);
  const heading = headingAlong(a, b);
  const pose = (h: number): TruckPose => ({
    position: [a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t],
    heading: h,
    visible: travelled >= 0 && travelled <= total,
  });
  if (parkedAt.end && d >= total) return pose(0);
  if (parkedAt.start && d < SETTLE) return pose(lerpAngle(0, heading, d / SETTLE));
  if (parkedAt.end && d > total - SETTLE) return pose(lerpAngle(heading, 0, (d - (total - SETTLE)) / SETTLE));
  return pose(heading);
}

/** Out of bay `bay`, through the gate and off along the road. */
const leaveRoute = (bay: number): Point[] => {
  const home = footCentre(PARKING[bay]);
  return [home, [home[0] + 8, home[1]], [GATE_X, home[1] + 6], [GATE_X, LANE_OUT], [OFF_SITE_X, LANE_OUT]];
};

/** Back along the road, in at the gate, along the aisle past the parked fleet and up beside the docks onto one. */
const returnRoute = (dock: number, kind: Truck["kind"]): Point[] => {
  const [stopX, stopZ] = dockStop(dock, kind);
  return [[OFF_SITE_X, LANE_IN], [GATE_X, LANE_IN], [GATE_X, AISLE_Z], [stopX, AISLE_Z], [stopX, stopZ]];
};

/**
 * Trucks that set off together leave nearest the gate first, each a moment
 * after the one before; trucks back together pull in at dock 1 a moment ahead
 * of dock 2, so they never drive into each other. Both gaps are shares of the
 * leg's time (0–1), not metres or minutes.
 */
const DEPART_GAP = 0.1;
const ARRIVE_GAP = 0.08;
const KINDS = Object.keys(TRUCK_LENGTH) as Truck["kind"][];
/** Metres a truck covers per whole leg, so the longest route fits after the longest wait. */
const LEAVE_SPEED =
  Math.max(...PARKING.map((_, bay) => routeLength(leaveRoute(bay)))) / (1 - (PARKING.length - 1) * DEPART_GAP);
const RETURN_SPEED =
  Math.max(...DOCKS.flatMap((_, i) => KINDS.map((kind) => routeLength(returnRoute(i + 1, kind))))) /
  (1 - (DOCKS.length - 1) * ARRIVE_GAP);

/**
 * Where a truck parked in bay `bay` (0-based, fleet order) is in `phase` of a
 * collection trip: out of its bay through the gate and off along the road, back
 * in through the gate onto a loading dock, then home to its bay.
 */
export function truckPose(phase: TruckPhase, bay: number, kind: Truck["kind"]): TruckPose {
  const parked = ([x, z]: Point): TruckPose => ({ position: [x, 0, z], heading: 0, visible: true });
  switch (phase.kind) {
    case "in-yard":
      return parked(footCentre(PARKING[bay]));
    case "out":
      return { ...parked([OFF_SITE_X, LANE_OUT]), visible: false };
    case "at-dock":
      return parked(dockStop(phase.dock, kind));
    case "leaving": {
      // Bays nearer the gate have the higher numbers.
      const wait = (PARKING.length - 1 - bay) * DEPART_GAP;
      return along(leaveRoute(bay), (phase.progress - wait) * LEAVE_SPEED);
    }
    case "returning": {
      const route = returnRoute(phase.dock, kind);
      const early = (DOCKS.length - phase.dock) * ARRIVE_GAP;
      const travelled = routeLength(route) - (1 - early - phase.progress) * RETURN_SPEED;
      return along(route, Math.min(travelled, routeLength(route)), { end: true });
    }
    case "reparking": {
      const route = [dockStop(phase.dock, kind), footCentre(PARKING[bay])];
      return along(route, phase.progress * routeLength(route), { start: true, end: true });
    }
  }
}

/** Height of a carried vault's centre above the ground the forklift stands on: just off the floor, level with a container's. */
const CARRY = CONTAINER.floor + VAULT_SIZE.height / 2;

/** Where the forklift waits, between the container lanes on the depot side of the bay; given as its forks' carry point. */
export const FORKLIFT_PARK: Vec3 = [45.5, CARRY, (CONTAINER_SPOTS[0][1] + CONTAINER_SPOTS[1][1]) / 2];

/** Loads go out through the dock nearer the container bay. */
const LOADING_DOCK = DOCKS[1];

/**
 * One run of the forklift: the path its forks' carry point follows (a carried
 * vault's centre), and the ground under the forklift at each point (the dock
 * apron is raised), and the vault on its forks if any. `reversing` runs the
 * first leg backwards, forks first.
 */
export interface ForkliftTrip {
  path: Vec3[];
  ground: number[];
  carrying: string | null;
  reversing: boolean;
}

/** A vault for the forklift to fetch from its slot and set down at a position of the container on `spot`. */
export interface ForkliftLoad {
  vaultId: string;
  slotId: string;
  spot: number;
  position: number;
}

/** In the depot, from `slotId` out to the yard below dock 2's apron: back out, lower, down the aisle, out of the door. */
function rackToYard(slotId: string): { path: Vec3[]; ground: number[] } {
  const slot = slotById(slotId);
  if (!slot) throw new Error(`Unknown slot ${slotId}`);
  const [x, y, z] = slotPosition(slotId);
  const aisle = aisleZ(slot.kind === "rack" ? RACKS.indexOf(slot.rack) : RACKS.length - 1);
  const { x0, x1, z0, z1 } = LOADING_DOCK;
  const doorZ = (z0 + z1) / 2;
  const onApron = DOCK_HEIGHT + CARRY;
  const points: [Vec3, number][] = [
    [[x, y, z], 0],
    [[x, y, aisle], 0],
    [[x, CARRY, aisle], 0],
    [[RECEIVING_X, CARRY, aisle], 0],
    [[RECEIVING_X, CARRY, doorZ], 0],
    [[x0, onApron, doorZ], DOCK_HEIGHT],
    [[x1, onApron, doorZ], DOCK_HEIGHT],
    [[x1 + 2.5, CARRY, doorZ], 0],
  ];
  // A floor bay needs no lift: drop the zero-length legs.
  const kept = points.filter(([p], i) => i === 0 || p.some((v, k) => v !== points[i - 1][0][k]));
  return { path: kept.map(([p]) => p), ground: kept.map(([, g]) => g) };
}

/** Just outside the doors of the container on `spot`. */
const doorway = (spot: number): Vec3 => [containerFootprint(spot).x0 - 2.5, CARRY, CONTAINER_SPOTS[spot][1]];

const reversed = <T>(xs: T[]) => [...xs].reverse();

/**
 * The forklift's runs for a Load & seal (PRD §6.3): from its parking spot to
 * each vault's slot and on to the vault's container position, deepest position
 * first so nothing blocks the way in, then back to park. It backs out of the
 * racks and out of the container.
 */
export function loadingTrips(loads: ForkliftLoad[]): ForkliftTrip[] {
  const trips: ForkliftTrip[] = [];
  let at: { point: Vec3; spot: number | null } = { point: FORKLIFT_PARK, spot: null };
  /** An empty run from where the forklift is (backing out of the container first, if it is in one) along `route`. */
  const emptyRun = (route: { path: Vec3[]; ground: number[] }): ForkliftTrip => {
    const lead: Vec3[] = at.spot === null ? [at.point] : [at.point, doorway(at.spot)];
    return { path: [...lead, ...route.path], ground: [...lead.map(() => 0), ...route.ground], carrying: null, reversing: at.spot !== null };
  };
  for (const { vaultId, slotId, spot, position } of [...loads].sort((a, b) => b.position - a.position)) {
    const out = rackToYard(slotId);
    trips.push(emptyRun({ path: reversed(out.path), ground: reversed(out.ground) }));
    const end = containerVaultPosition(spot, position);
    trips.push({ path: [...out.path, doorway(spot), end], ground: [...out.ground, 0, 0], carrying: vaultId, reversing: true });
    at = { point: end, spot };
  }
  trips.push(emptyRun({ path: [FORKLIFT_PARK], ground: [0] }));
  return trips;
}

/** Where the forklift is a share `t` (0–1) of the way along a trip (by length): its forks' carry point, the ground under it, and its heading. */
export interface ForkliftPose {
  load: Vec3;
  ground: number;
  /** Rotation about y: 0 has the forks pointing +x, π/2 pointing −z. */
  heading: number;
}

/** Each leg's heading: the way it drives (backwards for a reversing first leg); a straight lift keeps the last heading. */
function legHeadings({ path, reversing }: ForkliftTrip): number[] {
  const headings: number[] = [];
  path.slice(1).forEach((b, i) => {
    const [dx, dz] = [b[0] - path[i][0], b[2] - path[i][2]];
    const flip = reversing && i === 0 ? -1 : 1;
    headings.push(Math.hypot(dx, dz) < 1e-9 ? (headings[i - 1] ?? 0) : Math.atan2(-dz * flip, dx * flip));
  });
  return headings;
}

export function forkliftPose(trip: ForkliftTrip, t: number): ForkliftPose {
  const { path, ground } = trip;
  const legs = path.slice(1).map((b, i) => Math.hypot(...b.map((v, k) => v - path[i][k])));
  const headings = legHeadings(trip);
  const end = { load: path[path.length - 1], ground: ground[ground.length - 1], heading: headings[headings.length - 1] ?? 0 };
  if (t >= 1) return end;
  let rest = Math.max(t, 0) * legs.reduce((sum, l) => sum + l, 0);
  for (let i = 0; i < legs.length; i++) {
    if (rest <= legs[i] && legs[i] > 0) {
      const share = rest / legs[i];
      const [a, b] = [path[i], path[i + 1]];
      return {
        load: a.map((v, k) => v + (b[k] - v) * share) as Vec3,
        ground: ground[i] + (ground[i + 1] - ground[i]) * share,
        heading: headings[i],
      };
    }
    rest -= legs[i];
  }
  return end;
}

/**
 * How the forklift drives: metres a second on the flat (on average over a leg,
 * pulling away and braking included), metres a second the forks rise or fall,
 * radians a second it turns on the spot, and the seconds it spends at the end
 * of a run sliding its forks under a vault or setting one down.
 */
export const FORKLIFT_MOTION = { drive: 18, lift: 1.4, turn: 4, handle: 0.5 } as const;

/** Ease in and out: pull away gently, brake gently. */
const smoothstep = (t: number) => t * t * (3 - 2 * t);
/** The signed shortest turn from heading `a` to heading `b`. */
const turnBetween = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * A run timed the way a forklift drives it (PRD §6.3): it stops at each corner
 * and turns on the spot, pulls away and brakes on every leg, lifts and lowers
 * at standstill, and pauses at the end to pick up or set down its vault. Pass
 * `endHeading` to have it turn to face that way once it arrives, and park.
 * `poseAt(seconds)` gives where it is that far into the run.
 */
export function forkliftDrive(trip: ForkliftTrip, endHeading?: number): { seconds: number; poseAt: (s: number) => ForkliftPose } {
  const { path, ground } = trip;
  const headings = legHeadings(trip);
  const phases: { seconds: number; pose: (t: number) => ForkliftPose }[] = [];
  let heading = headings[0] ?? endHeading ?? 0;
  const turnTo = (at: number, to: number) => {
    const from = heading;
    const turn = turnBetween(from, to);
    if (Math.abs(turn) > 1e-3) {
      phases.push({
        seconds: Math.abs(turn) / FORKLIFT_MOTION.turn,
        pose: (t) => ({ load: path[at], ground: ground[at], heading: from + turn * smoothstep(t) }),
      });
    }
    heading = to;
  };
  path.slice(1).forEach((b, i) => {
    const a = path[i];
    turnTo(i, headings[i]);
    const flat = Math.hypot(b[0] - a[0], b[2] - a[2]);
    // A leg on the spot is a lift; a ramp lifts the forks with the ground, so it is just driven.
    const seconds = flat < 1e-9 ? Math.abs(b[1] - a[1]) / FORKLIFT_MOTION.lift : flat / FORKLIFT_MOTION.drive;
    if (seconds <= 0) return;
    phases.push({
      seconds,
      pose: (t) => {
        const share = smoothstep(t);
        return {
          load: a.map((v, k) => v + (b[k] - v) * share) as Vec3,
          ground: ground[i] + (ground[i + 1] - ground[i]) * share,
          heading: headings[i],
        };
      },
    });
  });
  const last = path.length - 1;
  if (endHeading !== undefined) turnTo(last, endHeading);
  const end: ForkliftPose = { load: path[last], ground: ground[last], heading };
  // Parked, there's nothing to handle.
  if (endHeading === undefined) phases.push({ seconds: FORKLIFT_MOTION.handle, pose: () => end });

  const seconds = phases.reduce((sum, p) => sum + p.seconds, 0);
  return {
    seconds,
    poseAt: (s) => {
      let rest = Math.max(s, 0);
      for (const phase of phases) {
        if (rest < phase.seconds) return phase.pose(rest / phase.seconds);
        rest -= phase.seconds;
      }
      return end;
    },
  };
}
