"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, Shape, ShapeGeometry, type Group, type Mesh, type MeshBasicMaterial } from "three";
import { selectionInfo, type Selection } from "@/ui/selection";
import { useDepot } from "@/store/provider";
import { InfoTag } from "./InfoTag";
import { SELECTION_COLOUR } from "./palette";
import { CLICK_TOLERANCE } from "./Vaults";

/** Metres of ground between an object's footprint and its selection frame. */
const MARGIN = 0.9;
const LINE = 0.22;
/** Seconds the frame takes to snap in from larger, and one pulse of the ripple. */
const POP_SECONDS = 0.25;
const RIPPLE_SECONDS = 1.6;
/** Just above whatever the object stands on, so the frame never flickers into it. */
const LIFT = 0.06;

/** The outline of a rounded rectangle, `w` by `h`, centred on the origin. */
function roundedRect(w: number, h: number, r: number, shape = new Shape()) {
  const [x, y] = [-w / 2, -h / 2];
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/** A flat rounded-rectangle frame `line` wide, lying in the xy plane. */
function frameGeometry(w: number, h: number, line: number) {
  const r = Math.min(w, h) * 0.25;
  const outer = roundedRect(w, h, r);
  outer.holes.push(roundedRect(w - line * 2, h - line * 2, Math.max(r - line, 0.05)));
  return new ShapeGeometry(outer, 12);
}

/** Pointer handlers that make a 3D object selectable: a click (not a camera drag) selects it. */
export function useSelectable(selection: Selection) {
  const select = useDepot((s) => s.select);
  return {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.delta > CLICK_TOLERANCE) return;
      e.stopPropagation();
      select(selection);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => void (document.body.style.cursor = ""),
  };
}

/** Whether `selection` is the one selected in the store. */
export function useIsSelected(selection: Selection) {
  return useDepot((s) => {
    const selected = s.ui.selected;
    if (!selected || selected.kind !== selection.kind) return false;
    return JSON.stringify(selected) === JSON.stringify(selection);
  });
}

/**
 * The strategy-game selection marker, drawn as a child of the selected object
 * so it follows it: a glowing frame on the ground around its `footprint`
 * (length along x, width along z) that snaps in and sends out a ripple,
 * corner brackets that breathe, and an info tag floating at `height`. Nothing
 * once the object has left the scene (a ship that has arrived).
 */
export function SelectionMarker({
  selection,
  footprint: [length, width],
  height,
}: {
  selection: Selection;
  footprint: [length: number, width: number];
  height: number;
}) {
  const depot = useDepot((s) => s.depot);
  const loading = useDepot((s) => s.ui.loading?.containerId ?? null);
  const info = useMemo(() => selectionInfo(depot, selection, loading), [depot, selection, loading]);
  const invalidate = useThree((s) => s.invalidate);

  const [w, h] = [length + MARGIN * 2, width + MARGIN * 2];
  const frame = useMemo(() => frameGeometry(w, h, LINE), [w, h]);
  const ripple = useMemo(() => frameGeometry(w, h, LINE * 0.6), [w, h]);
  useEffect(
    () => () => {
      frame.dispose();
      ripple.dispose();
    },
    [frame, ripple],
  );

  const root = useRef<Group>(null);
  const rippleMesh = useRef<Mesh>(null);
  const brackets = useRef<Group>(null);
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    startedAt.current = null;
  }, [selection]);

  useFrame(() => {
    if (!root.current) return;
    startedAt.current ??= performance.now();
    const elapsed = (performance.now() - startedAt.current) / 1000;
    const pop = Math.min(1, elapsed / POP_SECONDS);
    root.current.scale.setScalar(1 + 0.35 * (1 - pop) ** 2);

    const wave = (elapsed % RIPPLE_SECONDS) / RIPPLE_SECONDS;
    const r = rippleMesh.current!;
    r.scale.set(1 + wave * 0.35 * (w + 2) / w, 1 + wave * 0.35 * (h + 2) / h, 1);
    (r.material as MeshBasicMaterial).opacity = 0.55 * (1 - wave);

    const breathe = 0.18 * (1 + Math.sin(elapsed * 4));
    brackets.current!.children.forEach((corner, i) => {
      const [sx, sz] = CORNERS[i];
      corner.position.set(sx * (w / 2 + breathe), 0, sz * (h / 2 + breathe));
    });
    // The marker animates for as long as it is up, so keep the demand loop drawing.
    invalidate();
  });

  if (!info) return null;
  return (
    <group>
      <group ref={root} position={[0, LIFT, 0]}>
        <mesh geometry={frame} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={5}>
          <meshBasicMaterial color={SELECTION_COLOUR} transparent opacity={0.9} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={rippleMesh} geometry={ripple} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={5}>
          <meshBasicMaterial
            color={SELECTION_COLOUR}
            transparent
            opacity={0.5}
            depthWrite={false}
            blending={AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
        <group ref={brackets}>
          {CORNERS.map(([sx, sz]) => (
            <group key={`${sx}${sz}`} scale={[sx, 1, sz]}>
              <Bracket />
            </group>
          ))}
        </group>
      </group>
      <InfoTag info={info} height={height} />
    </group>
  );
}

/** The four corners as signs along x and z; each bracket is mirrored into its corner. */
const CORNERS: [number, number][] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

const ARM = 1.1;
const BRACKET_THICK = 0.2;

/** An L-shaped corner bracket standing just off the ground, its corner at the origin and its arms running back inwards. */
function Bracket() {
  return (
    <>
      {[
        { position: [-ARM / 2, 0.08, BRACKET_THICK / 2] as const, size: [ARM, 0.16, BRACKET_THICK] as const },
        { position: [BRACKET_THICK / 2, 0.08, -ARM / 2] as const, size: [BRACKET_THICK, 0.16, ARM] as const },
      ].map(({ position, size }, i) => (
        <mesh key={i} position={[...position]} raycast={() => null} renderOrder={6}>
          <boxGeometry args={[...size]} />
          <meshBasicMaterial color={SELECTION_COLOUR} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
