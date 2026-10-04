"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { isDriving, truckPhase } from "@/domain/fleet";
import { MINUTE } from "@/domain/time";
import type { Truck } from "@/domain/types";
import { useDepot } from "@/store/provider";
import { Block } from "./Block";
import { TRUCK_LENGTH, TRUCK_WIDTH, truckPose } from "./layout";
import { PALETTE } from "./palette";
import { SelectionMarker, useIsSelected, useSelectable } from "./SelectionMarker";
import { TruckLivery } from "./TruckLivery";

const WHEEL = 0.5;

/** A low-poly box truck built in code, centred on its footprint, cab towards +x. 18t trucks are longer and taller. */
function TruckModel({ kind }: { kind: Truck["kind"] }) {
  const big = kind === "18t";
  const length = TRUCK_LENGTH[kind];
  const cab = 1.9;
  const boxHeight = big ? 3.2 : 2.7;
  const width = TRUCK_WIDTH;
  const deck = WHEEL * 2;
  const body = length - cab - 0.2;
  const rear = -length / 2;
  const axles = big ? [rear + 1.4, rear + 2.8, length / 2 - 1.2] : [rear + 1.6, length / 2 - 1.2];
  return (
    <>
      <Block position={[rear + body / 2, deck + boxHeight / 2, 0]} size={[body, boxHeight, width]} color={PALETTE.truckBody} />
      <TruckLivery centre={[rear + body / 2, deck + boxHeight / 2, 0]} size={[body, boxHeight, width]} />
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
    </>
  );
}

/** A truck that can be clicked for where it is and the job it's on; its marker rides along with it. */
function SelectableTruck({ truck }: { truck: Truck }) {
  const selection = useMemo(() => ({ kind: "truck" as const, truckId: truck.id }), [truck.id]);
  const selected = useIsSelected(selection);
  const handlers = useSelectable(selection);
  return (
    <>
      <group {...handlers}>
        <TruckModel kind={truck.kind} />
      </group>
      {selected && <SelectionMarker selection={selection} footprint={[TRUCK_LENGTH[truck.kind], TRUCK_WIDTH]} height={5.2} />}
    </>
  );
}

/**
 * The fleet on its collection trips (PRD §6.1): each truck stands where
 * `truckPhase` puts it, so the 3D and the Yard / Fleet card agree. The clock
 * ticks a few times a second, so between ticks the trucks glide on at the sim
 * speed instead of hopping from tick to tick.
 */
export function Trucks() {
  const depot = useDepot((s) => s.depot);
  const { playing, speed } = useDepot((s) => s.clock);
  const invalidate = useThree((s) => s.invalidate);
  const groups = useRef<(Group | null)[]>([]);
  /** The sim time the trucks are drawn at: the clock's, or a little past it while playing. */
  const drawnSimTime = useRef(depot.simTime);

  // Redraw on every tick and jump; a frame that finds a truck on the move keeps the loop going.
  useEffect(() => invalidate(), [depot, playing, invalidate]);

  useFrame((_, delta) => {
    const now = depot.simTime;
    const glided = drawnSimTime.current + delta * speed * MINUTE;
    // Never behind the clock, nor more than a real second ahead of it (a jump, a reset, a pause).
    drawnSimTime.current = playing && glided >= now && glided <= now + speed * MINUTE ? glided : now;

    let moving = false;
    depot.trucks.forEach((truck, i) => {
      const group = groups.current[i];
      if (!group) return;
      const phase = truckPhase(depot, truck.id, drawnSimTime.current);
      const { position, heading, visible } = truckPose(phase, i, truck.kind);
      group.position.set(...position);
      group.rotation.y = heading;
      group.visible = visible;
      moving ||= isDriving(phase);
    });
    if (playing && moving) invalidate();
  });

  return (
    <>
      {depot.trucks.map((truck, i) => (
        <group key={truck.id} ref={(g) => void (groups.current[i] = g)}>
          <SelectableTruck truck={truck} />
        </group>
      ))}
    </>
  );
}
