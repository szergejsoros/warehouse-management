"use client";

import { useMemo } from "react";
import { dockStatus } from "@/domain/fleet";
import type { Truck } from "@/domain/types";
import { useDepot } from "@/store/provider";
import { Block } from "./Block";
import { DEPOT, DOCKS, FENCE_Z, GATE, PARKING, ROAD, SITE, TREES, type Footprint, type Vec3 } from "./layout";
import { PALETTE } from "./palette";
import { StaticInstances } from "./StaticInstances";

const YARD: Footprint = { x0: DEPOT.width + DEPOT.wallThickness, z0: SITE.z0, x1: SITE.x1, z1: FENCE_Z };
/** Lawn in front of the depot, between it and the road. */
const LAWN: Footprint = { x0: SITE.x0, z0: DEPOT.depth + DEPOT.wallThickness + 1, x1: YARD.x0, z1: FENCE_Z };

const centre = (f: Footprint, y: number): Vec3 => [(f.x0 + f.x1) / 2, y, (f.z0 + f.z1) / 2];

/** A flat surface whose top is flush with the depot floor (y = 0), raised `lift` above it. */
function Ground({ area, color, lift = 0 }: { area: Footprint; color: string; lift?: number }) {
  return <Block position={centre(area, lift - 0.05)} size={[area.x1 - area.x0, 0.1, area.z1 - area.z0]} color={color} />;
}

const DOCK_HEIGHT = 1.2;
const DOOR_HEIGHT = 4.6;

/** A raised dock apron with a door frame on the cut-down wall and a lamp: green free, orange busy. */
function Dock({ area, busy }: { area: Footprint; busy: boolean }) {
  const [, , z] = centre(area, 0);
  const width = area.z1 - area.z0;
  const frameX = area.x0 - DEPOT.wallThickness / 2;
  return (
    <group>
      <Block position={centre(area, DOCK_HEIGHT / 2)} size={[area.x1 - area.x0, DOCK_HEIGHT, width]} color={PALETTE.wall} />
      {[area.z0, area.z1].map((pz) => (
        <Block key={pz} position={[frameX, DOOR_HEIGHT / 2, pz]} size={[0.8, DOOR_HEIGHT, 0.3]} color={PALETTE.trim} />
      ))}
      <Block position={[frameX, DOOR_HEIGHT, z]} size={[0.8, 0.4, width + 0.3]} color={PALETTE.trim} />
      <mesh position={[area.x0 + 0.3, DOOR_HEIGHT - 0.6, area.z1 + 0.5]}>
        <sphereGeometry args={[0.28, 12, 8]} />
        <meshStandardMaterial
          color={busy ? PALETTE.dockBusy : PALETTE.dockFree}
          emissive={busy ? PALETTE.dockBusy : PALETTE.dockFree}
          emissiveIntensity={0.6}
        />
      </mesh>
    </group>
  );
}

/** Lines between the parking bays. */
const BAY_LINES: Vec3[] = [...PARKING.map((p) => p.z0), PARKING[PARKING.length - 1].z1].map((z) => [
  (PARKING[0].x0 + PARKING[0].x1) / 2,
  0.01,
  z,
]);

const WHEEL = 0.5;

/** A low-poly box truck built in code, cab towards +x. 18t trucks are longer and taller. */
function TruckModel({ kind, position }: { kind: Truck["kind"]; position: Vec3 }) {
  const big = kind === "18t";
  const length = big ? 10 : 8;
  const cab = 1.9;
  const boxHeight = big ? 3.2 : 2.7;
  const width = 2.4;
  const deck = WHEEL * 2;
  const body = length - cab - 0.2;
  const rear = -length / 2;
  const axles = big ? [rear + 1.4, rear + 2.8, length / 2 - 1.2] : [rear + 1.6, length / 2 - 1.2];
  return (
    <group position={position}>
      <Block position={[rear + body / 2, deck + boxHeight / 2, 0]} size={[body, boxHeight, width]} color={PALETTE.truckBody} />
      <Block position={[rear + body / 2, deck + 0.35, width / 2 + 0.01]} size={[body - 0.4, 0.3, 0.02]} color={PALETTE.truckCab} />
      <Block position={[length / 2 - cab / 2, deck + 1.1, 0]} size={[cab, 2.2, width]} color={PALETTE.truckCab} />
      <Block position={[length / 2 - 0.02, deck + 1.55, 0]} size={[0.06, 0.8, width - 0.4]} color={PALETTE.cut} />
      <Block position={[0, deck - 0.2, 0]} size={[length - 0.2, 0.3, width - 0.6]} color={PALETTE.upright} />
      {axles.flatMap((x) =>
        [-1, 1].map((side) => (
          <mesh key={`${x}${side}`} position={[x, WHEEL, side * (width / 2 - 0.25)]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[WHEEL, WHEEL, 0.45, 12]} />
            <meshStandardMaterial color={PALETTE.tyre} roughness={0.9} />
          </mesh>
        )),
      )}
    </group>
  );
}

/** A low-poly tree: a trunk and two stacked faceted crowns. */
function Tree({ x, z, scale }: { x: number; z: number; scale: number }) {
  return (
    <group position={[x, 0, z]} scale={scale}>
      <mesh position={[0, 0.8, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.25, 1.6, 6]} />
        <meshStandardMaterial color={PALETTE.trunk} flatShading />
      </mesh>
      <mesh position={[0, 2.4, 0]} castShadow>
        <icosahedronGeometry args={[1.4, 0]} />
        <meshStandardMaterial color={PALETTE.foliageDark} flatShading />
      </mesh>
      <mesh position={[0.2, 3.4, 0.1]} castShadow>
        <icosahedronGeometry args={[0.95, 0]} />
        <meshStandardMaterial color={PALETTE.foliage} flatShading />
      </mesh>
    </group>
  );
}

const FENCE_RUNS: [x0: number, x1: number][] = [
  [YARD.x0, GATE.x0],
  [GATE.x1, SITE.x1],
];
const FENCE_POSTS: Vec3[] = FENCE_RUNS.flatMap(([x0, x1]) =>
  Array.from({ length: Math.floor((x1 - x0) / 3) + 1 }, (_, i): Vec3 => [x0 + i * 3, 0.9, FENCE_Z]),
);

/** The yard fence along the road, with the gate: two posts, a barrier arm and a gatehouse. */
function FenceAndGate() {
  const gateZ = (GATE.z0 + GATE.z1) / 2;
  return (
    <group>
      <StaticInstances boxes={FENCE_POSTS} size={[0.15, 1.8, 0.15]} color={PALETTE.fence} />
      {FENCE_RUNS.flatMap(([x0, x1]) =>
        [0.7, 1.6].map((y) => (
          <Block key={`${x0}${y}`} position={[(x0 + x1) / 2, y, FENCE_Z]} size={[x1 - x0, 0.08, 0.06]} color={PALETTE.fence} />
        )),
      )}
      {[GATE.x0, GATE.x1].map((x) => (
        <Block key={x} position={[x, 1.2, gateZ]} size={[0.5, 2.4, 0.5]} color={PALETTE.trim} />
      ))}
      <Block position={[(GATE.x0 + GATE.x1) / 2, 1.1, gateZ]} size={[GATE.x1 - GATE.x0 - 0.6, 0.14, 0.14]} color={PALETTE.barrier} />
      <Block position={[GATE.x1 + 1.8, 1.3, FENCE_Z - 2]} size={[2.4, 2.6, 2.4]} color={PALETTE.wall} />
      <Block position={[GATE.x1 + 1.8, 2.7, FENCE_Z - 2]} size={[2.8, 0.2, 2.8]} color={PALETTE.trim} />
    </group>
  );
}

const ROAD_DASHES: Vec3[] = Array.from({ length: Math.floor((SITE.x1 - SITE.x0) / 5) }, (_, i): Vec3 => [
  SITE.x0 + 2.5 + i * 5,
  0.01,
  (ROAD.z0 + ROAD.z1) / 2,
]);

/** The yard: docks, truck parking with the fleet, the fence and gate, the road and trees (PRD §5). */
export function Yard() {
  const depot = useDepot((s) => s.depot);
  const docks = useMemo(() => dockStatus(depot).docks, [depot]);

  return (
    <group>
      <Ground area={YARD} color={PALETTE.yard} />
      <Ground area={LAWN} color={PALETTE.lawn} />
      <Ground area={{ x0: GATE.x0, z0: FENCE_Z, x1: GATE.x1, z1: ROAD.z0 }} color={PALETTE.yard} />
      <Ground area={{ x0: SITE.x0, z0: ROAD.z0, x1: SITE.x1, z1: ROAD.z1 }} color={PALETTE.road} />
      <StaticInstances boxes={ROAD_DASHES} size={[2.4, 0.02, 0.2]} color={PALETTE.marking} castShadow={false} />

      {docks.map(({ dock, job }, i) => (
        <Dock key={dock} area={DOCKS[i]} busy={job !== null} />
      ))}

      <StaticInstances
        boxes={BAY_LINES}
        size={[PARKING[0].x1 - PARKING[0].x0, 0.02, 0.15]}
        color={PALETTE.marking}
        castShadow={false}
      />
      {depot.trucks.map((truck, i) => (
        <TruckModel key={truck.id} kind={truck.kind} position={centre(PARKING[i], 0)} />
      ))}

      <FenceAndGate />
      {TREES.map(([x, z], i) => (
        <Tree key={i} x={x} z={z} scale={0.85 + ((i * 37) % 10) / 30} />
      ))}
    </group>
  );
}
