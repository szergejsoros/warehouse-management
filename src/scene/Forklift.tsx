"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import type { Group, Mesh } from "three";
import { useDepot } from "@/store/provider";
import { Block } from "./Block";
import { containerVaultPosition, FORKLIFT_PARK, forkliftDrive, forkliftPose, loadingTrips, slotPosition, VAULT_SIZE, type ForkliftPose } from "./layout";
import { PALETTE, TINT_COLOUR } from "./palette";
import { SelectionMarker, useIsSelected, useSelectable } from "./SelectionMarker";
import { VAULT_BOX } from "./Vaults";

/** From the mast to a carried vault's centre: the forks reach out under the vault's depth. */
const REACH = 0.1 + VAULT_SIZE.depth / 2;
/** The fixed outer mast; above it the inner mast slides up with the forks. */
const MAST_HEIGHT = 2.2;
const WHEEL = 0.28;

/** A compact counterbalance forklift built in code, forks towards +x from its mast at the origin. */
function ForkliftModel({ carriage, innerMast }: { carriage: React.Ref<Group>; innerMast: React.Ref<Group> }) {
  return (
    <>
      <Block position={[-0.8, 0.55, 0]} size={[1.3, 0.7, 1.1]} color={PALETTE.dockBusy} />
      <Block position={[-1.5, 0.65, 0]} size={[0.25, 0.9, 1.1]} color={PALETTE.tyre} />
      <Block position={[-0.95, 1.0, 0]} size={[0.45, 0.35, 0.5]} color={PALETTE.tyre} />
      {/* Overhead guard: four posts and a roof. */}
      {[-0.35, -1.25].flatMap((x) =>
        [-0.5, 0.5].map((z) => <Block key={`${x}${z}`} position={[x, 1.45, z]} size={[0.06, 1.1, 0.06]} color={PALETTE.tyre} />),
      )}
      <Block position={[-0.8, 2.0, 0]} size={[1.0, 0.06, 1.1]} color={PALETTE.dockBusy} />
      {[-0.35, 0.35].map((z) => (
        <Block key={z} position={[0, MAST_HEIGHT / 2, z]} size={[0.1, MAST_HEIGHT, 0.1]} color={PALETTE.upright} />
      ))}
      <group ref={innerMast}>
        {[-0.25, 0.25].map((z) => (
          <Block key={z} position={[0.04, MAST_HEIGHT / 2 + 0.1, z]} size={[0.08, MAST_HEIGHT, 0.08]} color={PALETTE.cut} />
        ))}
      </group>
      <group ref={carriage}>
        <Block position={[0.08, 0.35, 0]} size={[0.06, 0.7, 0.9]} color={PALETTE.tyre} />
        {[-0.3, 0.3].map((z) => (
          <Block key={z} position={[0.65, 0.03, z]} size={[1.1, 0.05, 0.12]} color={PALETTE.tyre} />
        ))}
      </group>
      {[-0.25, -1.25].flatMap((x) =>
        [-0.5, 0.5].map((z) => (
          <mesh key={`${x}${z}`} position={[x, WHEEL, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[WHEEL, WHEEL, 0.2, 12]} />
            <meshStandardMaterial color={PALETTE.tyre} roughness={0.9} />
          </mesh>
        )),
      )}
    </>
  );
}

/** A vault the forklift moves, drawn by the forklift until it has set every vault down. */
function LoadVault({ meshRef }: { meshRef: (mesh: Mesh | null) => void }) {
  return (
    <mesh ref={meshRef} castShadow>
      <boxGeometry args={VAULT_BOX} />
      <meshStandardMaterial color={TINT_COLOUR.stored} roughness={0.85} />
    </mesh>
  );
}

const FORKLIFT = { kind: "forklift" } as const;

/**
 * The yard forklift (PRD §6.3). It waits by the container bay; on Load & seal
 * it fetches each vault from its slot and sets it down in the container, one
 * run after another, then parks again. Until it is done it draws the vaults
 * itself: still in their slots, on its forks, or set down in the container.
 */
export function Forklift() {
  const loading = useDepot((s) => s.ui.loading);
  const finishLoading = useDepot((s) => s.finishLoading);
  const invalidate = useThree((s) => s.invalidate);
  const body = useRef<Group>(null);
  const carriage = useRef<Group>(null);
  const innerMast = useRef<Group>(null);
  const vaultMeshes = useRef<(Mesh | null)[]>([]);
  const selected = useIsSelected(FORKLIFT);
  const handlers = useSelectable(FORKLIFT);

  const parked = useMemo(() => forkliftPose({ path: [FORKLIFT_PARK], ground: [0], carrying: null, reversing: false }, 1), []);

  const plan = useMemo(() => {
    if (!loading) return null;
    const trips = loadingTrips(loading.vaults.map((v) => ({ ...v, spot: loading.spot })));
    let start = 0;
    const timed = trips.map((trip, i) => {
      // The last run takes it back to park, facing the way it waits.
      const { seconds, poseAt } = forkliftDrive(trip, i === trips.length - 1 ? parked.heading : undefined);
      const run = { trip, start, seconds, poseAt };
      start += seconds;
      return run;
    });
    // Each vault with the run that carries it.
    const vaults = loading.vaults.map((vault) => ({ vault, run: timed.find((r) => r.trip.carrying === vault.vaultId)! }));
    return { timed, vaults, total: start, spot: loading.spot };
  }, [loading, parked]);

  const place = (pose: ForkliftPose) => {
    const [x, y, z] = pose.load;
    body.current!.position.set(x - Math.cos(pose.heading) * REACH, pose.ground, z + Math.sin(pose.heading) * REACH);
    body.current!.rotation.y = pose.heading;
    const forks = y - VAULT_SIZE.height / 2 - pose.ground;
    carriage.current!.position.y = forks;
    innerMast.current!.position.y = Math.max(0, forks + 0.8 - MAST_HEIGHT);
  };

  // `place` only touches refs, so it needn't be a dependency.
  useLayoutEffect(() => {
    if (!plan) place(parked);
    invalidate();
  }, [plan, parked, invalidate]);

  /** When the current Load & seal set off (performance.now() ms). */
  const startedAt = useRef(0);
  useLayoutEffect(() => {
    startedAt.current = performance.now();
  }, [plan]);

  useFrame(() => {
    if (!plan) return;
    const elapsed = (performance.now() - startedAt.current) / 1000;
    if (elapsed >= plan.total) {
      place(parked);
      finishLoading();
      return;
    }
    const current = plan.timed.findLast((r) => r.start <= elapsed)!;
    const pose = current.poseAt(elapsed - current.start);
    place(pose);
    plan.vaults.forEach(({ vault, run }, k) => {
      const mesh = vaultMeshes.current[k];
      if (!mesh) return;
      if (elapsed < run.start) {
        mesh.position.set(...slotPosition(vault.slotId));
        mesh.rotation.y = 0;
      } else if (elapsed < run.start + run.seconds) {
        mesh.position.set(...pose.load);
        mesh.rotation.y = pose.heading + Math.PI / 2;
      } else {
        mesh.position.set(...containerVaultPosition(plan.spot, vault.position));
        mesh.rotation.y = Math.PI / 2;
      }
    });
    invalidate();
  });

  return (
    <>
      <group ref={body}>
        <group {...handlers}>
          <ForkliftModel carriage={carriage} innerMast={innerMast} />
        </group>
        {selected && (
          // The model reaches from its counterweight (x ≈ −1.6) to its fork tips (x ≈ 1.2): centre the marker on that.
          <group position={[-0.2, 0, 0]}>
            <SelectionMarker selection={FORKLIFT} footprint={[2.8, 1.3]} height={3.2} />
          </group>
        )}
      </group>
      {plan?.vaults.map(({ vault }, k) => (
        <LoadVault key={vault.vaultId} meshRef={(mesh) => void (vaultMeshes.current[k] = mesh)} />
      ))}
    </>
  );
}
