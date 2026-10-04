"use client";

import { Edges } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, Matrix4, SRGBColorSpace, type InstancedMesh } from "three";
import { ALL_SLOTS } from "@/domain/slots";
import { storedVaults } from "@/domain/warehouse";
import { useDepot } from "@/store/provider";
import { slotPosition, VAULT_SIZE } from "./layout";
import { SELECTED_COLOUR, TINT_COLOUR } from "./palette";

/** A click that moved further than this (px) was a camera drag, not a pick. */
export const CLICK_TOLERANCE = 4;

const SIZE = [VAULT_SIZE.width, VAULT_SIZE.height, VAULT_SIZE.depth] as const;
const matrix = new Matrix4();
const colour = new Color();

/** Plank lines and a frame on a white face, so the instance colour tints it like stained wood. */
function crateTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "rgba(110, 86, 52, 0.22)";
  for (const y of [21, 42]) g.fillRect(0, y, 64, 2);
  g.strokeStyle = "rgba(110, 86, 52, 0.35)";
  g.lineWidth = 6;
  g.strokeRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Every stored vault as one instanced mesh of wooden crates; click one to open its job. */
export function Vaults() {
  const depot = useDepot((s) => s.depot);
  const mode = useDepot((s) => s.ui.vaultColourMode);
  const selectedId = useDepot((s) => s.ui.selectedVaultId);
  const selectVault = useDepot((s) => s.selectVault);
  const setPreset = useDepot((s) => s.setPreset);
  const invalidate = useThree((s) => s.invalidate);
  const ref = useRef<InstancedMesh>(null);

  const vaults = useMemo(() => storedVaults(depot, mode), [depot, mode]);
  const texture = useMemo(crateTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);

  const selected = vaults.find((v) => v.id === selectedId);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    vaults.forEach((v, i) => {
      mesh.setMatrixAt(i, matrix.makeTranslation(...slotPosition(v.slotId)));
      mesh.setColorAt(i, colour.set(v.jobRef === selected?.jobRef ? SELECTED_COLOUR : TINT_COLOUR[v.tint]));
    });
    mesh.count = vaults.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Raycasting tests the bounding sphere first, so it must follow the instances.
    mesh.computeBoundingSphere();
    invalidate();
  }, [vaults, selected?.jobRef, invalidate]);

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_TOLERANCE || e.instanceId === undefined) return;
    e.stopPropagation();
    setPreset("warehouse");
    selectVault(vaults[e.instanceId].id);
  };

  return (
    <>
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, ALL_SLOTS.length]}
        castShadow
        receiveShadow
        onClick={onClick}
        onPointerOver={() => void (document.body.style.cursor = "pointer")}
        onPointerOut={() => void (document.body.style.cursor = "")}
      >
        <boxGeometry args={SIZE} />
        <meshStandardMaterial map={texture} roughness={0.85} />
      </instancedMesh>
      {selected && (
        <mesh position={slotPosition(selected.slotId)} scale={1.12} raycast={() => null}>
          <boxGeometry args={SIZE} />
          <meshBasicMaterial visible={false} />
          <Edges color={SELECTED_COLOUR} lineWidth={2.5} />
        </mesh>
      )}
    </>
  );
}
