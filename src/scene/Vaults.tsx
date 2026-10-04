"use client";

import { Edges } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, CanvasTexture, Color, Matrix4, SRGBColorSpace, Vector3, type InstancedMesh } from "three";
import { ALL_SLOTS } from "@/domain/slots";
import { storedVaults } from "@/domain/warehouse";
import { useDepot } from "@/store/provider";
import { pointAlong, receivingPath, slotPosition, VAULT_SIZE } from "./layout";
import { GLOW_COLOUR, SELECTED_COLOUR, TINT_COLOUR } from "./palette";

/** A click that moved further than this (px) was a camera drag, not a pick. */
export const CLICK_TOLERANCE = 4;

/** A vault's box geometry args. */
export const VAULT_BOX = [VAULT_SIZE.width, VAULT_SIZE.height, VAULT_SIZE.depth] as const;
/** Seconds a received vault takes from the dock to its slot, and between one vault setting off and the next. */
const ARRIVAL_SECONDS = 2.4;
const ARRIVAL_STAGGER = 0.7;

/** How much larger than its vault an allocated vault's glow shell is. */
const GLOW_SCALE = new Vector3(1.14, 1.14, 1.14);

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

/**
 * Every stored vault as one instanced mesh of wooden crates; click one to open
 * its job. Just-received vaults are carried in from their dock one after another.
 */
export function Vaults() {
  const depot = useDepot((s) => s.depot);
  const mode = useDepot((s) => s.ui.vaultColourMode);
  const selectedId = useDepot((s) => s.ui.selectedVaultId);
  const selectVault = useDepot((s) => s.selectVault);
  const arrival = useDepot((s) => s.ui.arrival);
  // While receiving, occupied slots can't be picked, so the stored vaults don't respond to clicks.
  const receiving = useDepot((s) => s.ui.receiving !== null);
  const invalidate = useThree((s) => s.invalidate);
  const ref = useRef<InstancedMesh>(null);

  const vaults = useMemo(() => storedVaults(depot, mode), [depot, mode]);
  const texture = useMemo(crateTexture, []);
  useEffect(() => () => texture.dispose(), [texture]);

  const selected = vaults.find((v) => v.id === selectedId);
  const glowing = useMemo(() => vaults.filter((v) => v.glow).map((v) => v.slotId), [vaults]);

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

  /** When the current arrival set off (performance.now() ms); null once every vault is in. */
  const arrivalStart = useRef<number | null>(null);
  // A layout effect, so the start is set before the first frame draws the new vaults.
  useLayoutEffect(() => {
    arrivalStart.current = arrival ? performance.now() : null;
    invalidate();
  }, [arrival, invalidate]);

  /** Each arriving vault's instance and route, worked out once per arrival rather than per frame. */
  const arriving = useMemo(() => {
    if (!arrival) return [];
    const index = new Map(vaults.map((v, i) => [v.id, i]));
    return arrival.vaultIds.flatMap((id) => {
      const i = index.get(id);
      return i === undefined ? [] : [{ i, path: receivingPath(arrival.dock, vaults[i].slotId) }];
    });
  }, [arrival, vaults]);

  useFrame(() => {
    const start = arrivalStart.current;
    if (start === null) return;
    const mesh = ref.current!;
    const elapsed = (performance.now() - start) / 1000;
    arriving.forEach(({ i, path }, k) => {
      const t = (elapsed - k * ARRIVAL_STAGGER) / ARRIVAL_SECONDS;
      mesh.setMatrixAt(i, matrix.makeTranslation(...pointAlong(path, t)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (elapsed < (arriving.length - 1) * ARRIVAL_STAGGER + ARRIVAL_SECONDS) {
      invalidate();
    } else {
      arrivalStart.current = null;
      mesh.computeBoundingSphere();
    }
  });

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_TOLERANCE || e.instanceId === undefined) return;
    e.stopPropagation();
    if (!receiving) selectVault(vaults[e.instanceId].id);
  };

  return (
    <>
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, ALL_SLOTS.length]}
        castShadow
        receiveShadow
        onClick={onClick}
        onPointerOver={() => void (document.body.style.cursor = receiving ? "not-allowed" : "pointer")}
        onPointerOut={() => void (document.body.style.cursor = "")}
      >
        <boxGeometry args={VAULT_BOX} />
        <meshStandardMaterial map={texture} roughness={0.85} />
      </instancedMesh>
      <AllocatedGlow slotIds={glowing} />
      {selected && (
        <mesh position={slotPosition(selected.slotId)} scale={1.12} raycast={() => null}>
          <boxGeometry args={VAULT_BOX} />
          <meshBasicMaterial visible={false} />
          <Edges color={SELECTED_COLOUR} lineWidth={2.5} />
        </mesh>
      )}
    </>
  );
}

/** A soft additive shell around each vault allocated to a container, so the load stands out in the racks (PRD §6.3). */
function AllocatedGlow({ slotIds }: { slotIds: string[] }) {
  const invalidate = useThree((s) => s.invalidate);
  const ref = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current!;
    slotIds.forEach((slotId, i) =>
      mesh.setMatrixAt(i, matrix.makeTranslation(...slotPosition(slotId)).scale(GLOW_SCALE)),
    );
    mesh.count = slotIds.length;
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, [slotIds, invalidate]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, ALL_SLOTS.length]} raycast={() => null} renderOrder={1}>
      <boxGeometry args={VAULT_BOX} />
      <meshBasicMaterial
        color={GLOW_COLOUR}
        transparent
        opacity={0.45}
        blending={AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </instancedMesh>
  );
}
