"use client";

import { Edges } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Matrix4, type InstancedMesh } from "three";
import { nearestFreeSlots } from "@/domain/receiving";
import { ALL_SLOTS } from "@/domain/slots";
import { useDepot } from "@/store/provider";
import { Label } from "./Label";
import { slotPosition, VAULT_SIZE, type Vec3 } from "./layout";
import { PALETTE, SELECTED_COLOUR } from "./palette";
import { CLICK_TOLERANCE, VAULT_BOX } from "./Vaults";

const matrix = new Matrix4();

const above = ([x, y, z]: Vec3): Vec3 => [x, y + VAULT_SIZE.height / 2 + 0.6, z];

/**
 * The Receive flow in 3D (PRD §6.2): each planned vault as a ghost crate
 * labelled V1, V2…, and every empty rack slot as a faint outline that can be
 * clicked to move the active vault there. Occupied slots offer nothing to click.
 */
export function ReceivingSlots() {
  const receiving = useDepot((s) => s.ui.receiving);
  const depot = useDepot((s) => s.depot);
  const pickSlot = useDepot((s) => s.pickReceivingSlot);
  const selectVault = useDepot((s) => s.selectReceivingVault);
  const invalidate = useThree((s) => s.invalidate);
  const ref = useRef<InstancedMesh>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const plan = receiving?.plan;
  const empty = useMemo(() => (plan ? nearestFreeSlots(depot, ALL_SLOTS.length, plan.slots) : []), [depot, plan]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    empty.forEach((slotId, i) => mesh.setMatrixAt(i, matrix.makeTranslation(...slotPosition(slotId))));
    mesh.count = empty.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [empty, invalidate]);

  // Picking moves the hovered slot into the plan; leaving the flow drops the hover.
  useEffect(() => setHovered(null), [empty]);
  useEffect(() => invalidate(), [receiving, hovered, invalidate]);
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  if (!receiving || !plan) return null;

  const onPick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_TOLERANCE || e.instanceId === undefined) return;
    e.stopPropagation();
    pickSlot(empty[e.instanceId]);
  };

  return (
    <>
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, ALL_SLOTS.length]}
        onClick={onPick}
        onPointerMove={(e) => {
          // An empty slot seen through a stored vault is behind it, not under the pointer.
          const front = e.intersections[0]?.object === e.object;
          setHovered(front && e.instanceId !== undefined ? empty[e.instanceId] : null);
          if (front) document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(null);
          document.body.style.cursor = "";
        }}
      >
        <boxGeometry args={VAULT_BOX} />
        <meshBasicMaterial color={PALETTE.trim} transparent opacity={0.12} depthWrite={false} />
      </instancedMesh>
      {hovered && (
        <mesh position={slotPosition(hovered)} raycast={() => null}>
          <boxGeometry args={VAULT_BOX} />
          <meshBasicMaterial color={SELECTED_COLOUR} transparent opacity={0.25} depthWrite={false} />
          <Edges color={SELECTED_COLOUR} lineWidth={2} />
        </mesh>
      )}
      {plan.slots.map((slotId, i) => {
        const active = i === receiving.activeVault;
        const colour = active ? SELECTED_COLOUR : PALETTE.trim;
        return (
          <group key={slotId}>
            <mesh
              position={slotPosition(slotId)}
              onClick={(e) => {
                if (e.delta > CLICK_TOLERANCE) return;
                e.stopPropagation();
                selectVault(i);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => void (document.body.style.cursor = "")}
            >
              <boxGeometry args={VAULT_BOX} />
              <meshBasicMaterial color={colour} transparent opacity={active ? 0.55 : 0.35} depthWrite={false} />
              <Edges color={colour} lineWidth={active ? 2.5 : 1.5} />
            </mesh>
            <Label text={`V${i + 1}`} position={above(slotPosition(slotId))} />
          </group>
        );
      })}
    </>
  );
}
