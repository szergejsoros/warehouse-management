"use client";

import { Edges } from "@react-three/drei";
import { useMemo } from "react";
import { containerPositions, fillStats } from "@/domain/consolidation";
import { upcomingContainers } from "@/domain/kpis";
import { CONTAINER_STATUS_LABEL } from "@/domain/types";
import { useDepot } from "@/store/provider";
import { Block } from "./Block";
import { Label } from "./Label";
import { CONTAINER, CONTAINER_SPOTS, containerFootprint, containerVaultPosition, VAULT_SIZE, type Vec3 } from "./layout";
import { CONTAINER_COLOUR, PALETTE, SELECTED_COLOUR, TINT_COLOUR } from "./palette";
import { StaticInstances } from "./StaticInstances";

const { length: L, width: W, height: H, floor: FLOOR } = CONTAINER;
const SKIN = 0.06;
const PAD_MARGIN = 3;

/** Vaults stand in a container side-on: their width across it, their depth along it. */
const VAULT_BOX: Vec3 = [VAULT_SIZE.depth, VAULT_SIZE.height, VAULT_SIZE.width];

/** Corrugation ribs down the far wall, in container-local coordinates. */
const RIBS: Vec3[] = Array.from({ length: Math.floor(L / 0.5) - 1 }, (_, i): Vec3 => [
  -L / 2 + 0.5 * (i + 1),
  FLOOR + H / 2,
  -W / 2 + SKIN + 0.03,
]);

/**
 * One 40HC on its spot, cut away for the camera: no roof and the near long side
 * sawn down to a sill. The doors at the depot end stand wide open until it is sealed.
 */
function OpenContainer({ spot, color, sealed }: { spot: number; color: string; sealed: boolean }) {
  const [x, z] = CONTAINER_SPOTS[spot];
  const leaf = W / 2;
  return (
    <group position={[x, 0, z]}>
      <Block position={[0, FLOOR / 2, 0]} size={[L, FLOOR, W]} color={PALETTE.cut} />
      <Block position={[0, FLOOR + H / 2, -W / 2 + SKIN / 2]} size={[L, H, SKIN]} color={color} />
      <Block position={[L / 2 - SKIN / 2, FLOOR + H / 2, 0]} size={[SKIN, H, W]} color={color} />
      <Block position={[0, FLOOR + 0.25, W / 2 - SKIN / 2]} size={[L, 0.5, SKIN]} color={color} />
      <Block position={[0, FLOOR + 0.52, W / 2 - SKIN / 2]} size={[L, 0.04, SKIN + 0.02]} color={PALETTE.cut} />
      <Block position={[0, FLOOR + H - 0.06, -W / 2 + SKIN / 2]} size={[L, 0.12, SKIN + 0.04]} color={PALETTE.cut} />
      <StaticInstances boxes={RIBS} size={[0.05, H - 0.2, 0.06]} color={PALETTE.wall} castShadow={false} />
      {/* Doors hinge on the two door-end corners and swing out and back, 120° open; sealed, they close. */}
      {[
        { hingeZ: -W / 2, open: (-2 * Math.PI) / 3, side: 1 },
        { hingeZ: W / 2, open: (2 * Math.PI) / 3, side: -1 },
      ].map(({ hingeZ, open, side }) => (
        <group key={hingeZ} position={[-L / 2, 0, hingeZ]} rotation={[0, sealed ? 0 : open, 0]}>
          <Block position={[0, FLOOR + H / 2, (side * leaf) / 2]} size={[SKIN, H, leaf]} color={color} />
        </group>
      ))}
    </group>
  );
}

/** A vault inside a container: solid once loaded, a glowing ghost while only planned. */
function ContainerVault({ position, loaded }: { position: Vec3; loaded: boolean }) {
  return (
    <mesh position={position} castShadow={loaded}>
      <boxGeometry args={VAULT_BOX} />
      {loaded ? (
        <meshStandardMaterial color={TINT_COLOUR.stored} roughness={0.85} />
      ) : (
        <meshStandardMaterial
          color={TINT_COLOUR.allocated}
          emissive={TINT_COLOUR.allocated}
          emissiveIntensity={0.35}
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      )}
      <Edges color={loaded ? PALETTE.trunk : TINT_COLOUR.allocated} />
    </mesh>
  );
}

/** An outline around the container on `spot`, for the one picked in search. */
function Highlight({ spot }: { spot: number }) {
  const [x, z] = CONTAINER_SPOTS[spot];
  return (
    <mesh position={[x, (FLOOR + H) / 2, z]} raycast={() => null}>
      <boxGeometry args={[L + 0.5, FLOOR + H + 0.5, W + 0.5]} />
      <meshBasicMaterial visible={false} />
      <Edges color={SELECTED_COLOUR} lineWidth={2.5} />
    </mesh>
  );
}

/**
 * The container loading bay: the next two sailings' containers, with their
 * planned and loaded vaults (PRD §5). While the forklift is loading, it draws
 * the vaults it moves.
 */
export function ContainerBay() {
  const depot = useDepot((s) => s.depot);
  const flyTo = useDepot((s) => s.ui.flyTo);
  const loading = useDepot((s) => s.ui.loading);
  const highlighted = flyTo?.target.kind === "container" ? flyTo.target.containerId : null;
  const bay = useMemo(
    () =>
      upcomingContainers(depot)
        .slice(0, CONTAINER_SPOTS.length)
        .map(({ container }) => ({
          id: container.id,
          status: container.status,
          positions: containerPositions(depot, container.id),
          fillPct: fillStats(depot, container.id).fillPct,
        })),
    [depot],
  );

  const pad = {
    x0: containerFootprint(0).x0 - PAD_MARGIN,
    x1: containerFootprint(0).x1 + PAD_MARGIN,
    z0: Math.min(...CONTAINER_SPOTS.map((_, i) => containerFootprint(i).z0)) - PAD_MARGIN,
    z1: Math.max(...CONTAINER_SPOTS.map((_, i) => containerFootprint(i).z1)) + PAD_MARGIN,
  };

  return (
    <group>
      <Block
        position={[(pad.x0 + pad.x1) / 2, 0.02, (pad.z0 + pad.z1) / 2]}
        size={[pad.x1 - pad.x0, 0.04, pad.z1 - pad.z0]}
        color={PALETTE.floor}
      />
      {bay.map(({ id, status, positions, fillPct }, spot) => {
        const [x, z] = CONTAINER_SPOTS[spot];
        const beingLoaded = loading?.containerId === id;
        const carried = new Set(beingLoaded ? loading.vaults.map((v) => v.vaultId) : []);
        const label = status === "open" ? `${Math.round(fillPct)}%` : CONTAINER_STATUS_LABEL[status];
        return (
          <group key={id}>
            <OpenContainer spot={spot} color={CONTAINER_COLOUR[spot]} sealed={status !== "open" && !beingLoaded} />
            {id === highlighted && <Highlight spot={spot} />}
            {positions.map(
              (p, i) =>
                p &&
                !carried.has(p.vaultId) && (
                  <ContainerVault
                    key={p.vaultId}
                    position={containerVaultPosition(spot, i + 1)}
                    loaded={p.state === "loaded"}
                  />
                ),
            )}
            <Label text={`${id} · ${label}`} position={[x, FLOOR + H + 1.2, z]} />
          </group>
        );
      })}
    </group>
  );
}
