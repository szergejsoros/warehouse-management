"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, SRGBColorSpace, type Sprite, type SpriteMaterial } from "three";
import type { SelectionInfo } from "@/ui/selection";
import { SELECTION_COLOUR } from "./palette";

const SCALE = 2;
const WIDTH = 270 * SCALE;
const PAD = 14 * SCALE;
const TITLE_PX = 17 * SCALE;
const SUB_PX = 12 * SCALE;
const ROW_PX = 12.5 * SCALE;
const ROW_GAP = 21 * SCALE;
const POINTER = 10 * SCALE;
/**
 * The tag keeps one size on screen however far the camera is, like a unit
 * card. Unattenuated sprites are scaled in view-height units: the camera's
 * full view height (2·tan 17.5°) spans a 900px-tall window, so this is one
 * canvas pixel at 1440 × 900, and the tag scales with the window.
 */
const SCREEN_PER_PX = (2 * Math.tan((17.5 * Math.PI) / 180)) / 900 / SCALE;
/** Seconds the tag takes to rise and fade in. */
const ENTER_SECONDS = 0.28;

const FONT = "system-ui, sans-serif";

/** A white card with an accent edge: title, muted subtitle, then label–value rows, and a pointer down to its object. */
function cardTexture({ title, subtitle, rows }: SelectionInfo) {
  const canvas = document.createElement("canvas");
  const bodyHeight = PAD + TITLE_PX + 8 * SCALE + SUB_PX + 12 * SCALE + rows.length * ROW_GAP + PAD - 6 * SCALE;
  canvas.width = WIDTH;
  canvas.height = bodyHeight + POINTER;
  const g = canvas.getContext("2d")!;

  g.fillStyle = "#ffffff";
  g.strokeStyle = "#e4e5ef";
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(1, 1, WIDTH - 2, bodyHeight - 2, 14 * SCALE);
  g.fill();
  g.stroke();
  // The pointer, in the accent, under the card's middle.
  g.fillStyle = SELECTION_COLOUR;
  g.beginPath();
  g.moveTo(WIDTH / 2 - POINTER, bodyHeight - 1);
  g.lineTo(WIDTH / 2 + POINTER, bodyHeight - 1);
  g.lineTo(WIDTH / 2, bodyHeight + POINTER - 1);
  g.fill();
  // An accent bar down the left edge, like a unit card's team colour.
  g.fillRect(PAD - 6 * SCALE, PAD, 3 * SCALE, bodyHeight - PAD * 2);

  const x = PAD + 4 * SCALE;
  let y = PAD;
  g.textBaseline = "top";
  g.fillStyle = "#23253a";
  g.font = `650 ${TITLE_PX}px ${FONT}`;
  g.fillText(title, x, y, WIDTH - x - PAD);
  y += TITLE_PX + 8 * SCALE;
  g.fillStyle = "#7a7d96";
  g.font = `500 ${SUB_PX}px ${FONT}`;
  g.fillText(subtitle, x, y, WIDTH - x - PAD);
  y += SUB_PX + 12 * SCALE;

  for (const [label, value] of rows) {
    g.fillStyle = "#7a7d96";
    g.font = `500 ${ROW_PX}px ${FONT}`;
    g.textAlign = "left";
    g.fillText(label, x, y);
    // Measured in the label's font, so the value never runs into it.
    const labelWidth = g.measureText(label).width;
    g.fillStyle = "#23253a";
    g.font = `600 ${ROW_PX}px ${FONT}`;
    g.textAlign = "right";
    g.fillText(value, WIDTH - PAD, y, WIDTH - PAD - x - labelWidth - 12 * SCALE);
    y += ROW_GAP;
  }
  return canvas;
}

/**
 * The floating info tag over a selected object, strategy-game style. A sprite
 * rather than drei's Html, like `Label`, so the HUD cards always sit on top.
 * It rises and fades in when it appears. `height` is where its pointer touches
 * down, in the parent's space.
 */
export function InfoTag({ info, height }: { info: SelectionInfo; height: number }) {
  const key = JSON.stringify(info);
  const { texture, size } = useMemo(() => {
    const canvas = cardTexture(info);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return { texture, size: [canvas.width * SCREEN_PER_PX, canvas.height * SCREEN_PER_PX] as const };
    // The info is a fresh object on every tick; redraw only when what it says changes.
  }, [key]);
  useEffect(() => () => texture.dispose(), [texture]);

  const sprite = useRef<Sprite>(null);
  const shownAt = useRef<number | null>(null);
  useFrame(() => {
    const s = sprite.current;
    if (!s) return;
    shownAt.current ??= performance.now();
    const t = Math.min(1, (performance.now() - shownAt.current) / 1000 / ENTER_SECONDS);
    const eased = 1 - (1 - t) ** 3;
    s.position.y = height + (1 - eased) * 0.8;
    (s.material as SpriteMaterial).opacity = eased;
  });

  return (
    <sprite ref={sprite} position={[0, height, 0]} center={[0.5, 0]} scale={[size[0], size[1], 1]} raycast={() => null} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent opacity={0} toneMapped={false} sizeAttenuation={false} />
    </sprite>
  );
}
