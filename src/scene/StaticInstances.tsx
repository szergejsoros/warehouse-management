"use client";

import { useLayoutEffect, useRef } from "react";
import { Matrix4, type InstancedMesh } from "three";
import type { Vec3 } from "./layout";

const matrix = new Matrix4();

/** Many identical boxes in one draw call: rack uprights, beams, floor markings. */
export function StaticInstances({
  boxes,
  size,
  color,
  castShadow = true,
}: {
  /** Centre of each box. */
  boxes: readonly Vec3[];
  size: Vec3;
  color: string;
  castShadow?: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    boxes.forEach((p, i) => mesh.setMatrixAt(i, matrix.makeTranslation(...p)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [boxes]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, boxes.length]} castShadow={castShadow} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </instancedMesh>
  );
}
