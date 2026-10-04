"use client";

import type { Vec3 } from "./layout";

/** A plain shaded box: the building block of walls, docks, trucks and containers. */
export function Block({ position, size, color }: { position: Vec3; size: Vec3; color: string }) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  );
}
