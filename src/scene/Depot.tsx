"use client";

import { ALL_SLOTS, BAYS_PER_RACK, LEVELS_PER_BAY, RACKS } from "@/domain/slots";
import { beamHeight, DEPOT, RACK, rackCentreZ, slotPosition, type Vec3 } from "./layout";
import { PALETTE } from "./palette";
import { StaticInstances } from "./StaticInstances";

const UPRIGHT = 0.12;
const BEAM: Vec3 = [RACK.length, 0.12, 0.08];

const edges = (z: number) => [z - RACK.depth / 2, z + RACK.depth / 2];

const UPRIGHTS: Vec3[] = RACKS.flatMap((_, r) =>
  edges(rackCentreZ(r)).flatMap((z) =>
    Array.from({ length: BAYS_PER_RACK + 1 }, (_, b): Vec3 => [RACK.startX + b * RACK.bayWidth, RACK.height / 2, z]),
  ),
);

const BEAMS: Vec3[] = RACKS.flatMap((_, r) =>
  edges(rackCentreZ(r)).flatMap((z) =>
    Array.from(
      { length: LEVELS_PER_BAY },
      (_, l): Vec3 => [RACK.startX + RACK.length / 2, beamHeight(l + 1) - BEAM[1] / 2, z],
    ),
  ),
);

/** A painted rectangle under each floor quarantine bay. */
const QUARANTINE_MARKS: Vec3[] = ALL_SLOTS.filter((s) => s.kind === "quarantine").map((s) => {
  const [x, , z] = slotPosition(s.id);
  return [x, 0.01, z];
});

function Block({ position, size, color }: { position: Vec3; size: Vec3; color: string }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  );
}

/**
 * A wall from (x0, z0) to (x1, z1) on the floor plan, `height` tall, finished
 * with a cap: a periwinkle coping on full-height walls, a sawn edge on cut-away ones.
 */
function Wall({ x0, z0, x1, z1, height, cap }: { x0: number; z0: number; x1: number; z1: number; height: number; cap: "trim" | "cut" }) {
  const [w, d] = [x1 - x0, z1 - z0];
  const [cx, cz] = [x0 + w / 2, z0 + d / 2];
  const capHeight = cap === "trim" ? 0.4 : 0.04;
  return (
    <>
      <Block position={[cx, height / 2, cz]} size={[w, height, d]} color={PALETTE.wall} />
      <Block
        position={[cx, height + capHeight / 2, cz]}
        size={[w, capHeight, d]}
        color={cap === "trim" ? PALETTE.trim : PALETTE.cut}
      />
    </>
  );
}

/** The depot building: floor, walls cut away at the front so the racks show, and racks A–J. */
export function Depot() {
  const { width, depth, wallHeight, cutHeight, wallThickness: t } = DEPOT;
  return (
    <group>
      {/* The site plate the whole world stands on. */}
      <Block position={[34, -0.9, 25]} size={[84, 1.5, 66]} color={PALETTE.plate} />
      <Block position={[width / 2, -0.075, depth / 2]} size={[width, 0.15, depth]} color={PALETTE.floor} />

      <Wall x0={-t} z0={-t} x1={width} z1={0} height={wallHeight} cap="trim" />
      <Wall x0={-t} z0={0} x1={0} z1={depth} height={wallHeight} cap="trim" />
      <Wall x0={-t} z0={depth} x1={width + t} z1={depth + t} height={cutHeight} cap="cut" />
      <Wall x0={width} z0={-t} x1={width + t} z1={depth} height={cutHeight} cap="cut" />

      <StaticInstances boxes={UPRIGHTS} size={[UPRIGHT, RACK.height, UPRIGHT]} color={PALETTE.upright} />
      <StaticInstances boxes={BEAMS} size={BEAM} color={PALETTE.beam} />
      <StaticInstances
        boxes={QUARANTINE_MARKS}
        size={[2.1, 0.02, 1.4]}
        color={PALETTE.quarantine}
        castShadow={false}
      />
    </group>
  );
}
