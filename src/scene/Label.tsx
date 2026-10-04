"use client";

import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import type { Vec3 } from "./layout";

const SCALE = 2;
const FONT_PX = 22 * SCALE;
const PAD_X = 14 * SCALE;
const HEIGHT = 40 * SCALE;
/** World height of a label (metres); its width follows the text. */
const WORLD_HEIGHT = 1.1;

/** A white pill with dark text drawn onto a canvas. */
function pillTexture(text: string) {
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d")!;
  const font = `600 ${FONT_PX}px system-ui, sans-serif`;
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width + PAD_X * 2);
  canvas.height = HEIGHT;
  g.font = font;
  g.fillStyle = "rgba(255, 255, 255, 0.92)";
  g.beginPath();
  g.roundRect(1, 1, canvas.width - 2, HEIGHT - 2, HEIGHT / 2);
  g.fill();
  g.strokeStyle = "#e4e5ef";
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = "#23253a";
  g.textBaseline = "middle";
  g.fillText(text, PAD_X, HEIGHT / 2 + SCALE);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: canvas.width / canvas.height };
}

/**
 * A screen-facing text pill in the 3D world. A sprite rather than drei's Html,
 * so labels stay inside the WebGL scene: no extra React roots, and the HUD cards
 * always sit on top.
 */
export function Label({ text, position }: { text: string; position: Vec3 }) {
  const { texture, aspect } = useMemo(() => pillTexture(text), [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[WORLD_HEIGHT * aspect, WORLD_HEIGHT, 1]} raycast={() => null}>
      <spriteMaterial map={texture} depthTest={false} transparent toneMapped={false} />
    </sprite>
  );
}
