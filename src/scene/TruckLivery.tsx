"use client";

import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import type { Vec3 } from "./layout";
import { PALETTE } from "./palette";

/** The GRX Relo brand: the top bar's logo colours. */
const BRAND = { accent: "#6e6cf0", ink: "#23253a", muted: "#8b8ea6" };
/** Canvas pixels per metre of truck body. */
const PX_PER_M = 160;

/** Draws the brand badge (a rounded square with a white "G") with its top-left corner at x, y. */
function badge(g: CanvasRenderingContext2D, x: number, y: number, size: number) {
  g.fillStyle = BRAND.accent;
  g.beginPath();
  g.roundRect(x, y, size, size, size * 0.24);
  g.fill();
  g.fillStyle = "#ffffff";
  g.font = `800 ${size * 0.62}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("G", x + size / 2, y + size * 0.54);
}

/** A side of the box body: the badge and wordmark, a tagline, and a swoosh along the sill. */
function sideTexture(length: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(length * PX_PER_M);
  canvas.height = Math.round(height * PX_PER_M);
  const g = canvas.getContext("2d")!;
  const [w, h] = [canvas.width, canvas.height];
  g.fillStyle = PALETTE.truckBody;
  g.fillRect(0, 0, w, h);

  // The swoosh: a band along the sill that sweeps up towards both ends.
  g.fillStyle = BRAND.accent;
  g.beginPath();
  g.moveTo(0, h);
  g.lineTo(0, h * 0.72);
  g.bezierCurveTo(w * 0.3, h * 0.9, w * 0.7, h * 0.9, w, h * 0.72);
  g.lineTo(w, h);
  g.fill();
  g.fillStyle = "rgba(110, 108, 240, 0.35)";
  g.beginPath();
  g.moveTo(0, h * 0.66);
  g.bezierCurveTo(w * 0.3, h * 0.84, w * 0.7, h * 0.84, w, h * 0.66);
  g.lineTo(w, h * 0.7);
  g.bezierCurveTo(w * 0.7, h * 0.88, w * 0.3, h * 0.88, 0, h * 0.7);
  g.fill();

  // Badge and wordmark, centred.
  const size = h * 0.3;
  g.font = `800 ${size * 0.82}px system-ui, sans-serif`;
  const word = g.measureText("GRX Relo").width;
  const gap = size * 0.3;
  const x = (w - (size + gap + word)) / 2;
  const y = h * 0.14;
  badge(g, x, y, size);
  g.fillStyle = BRAND.ink;
  g.font = `800 ${size * 0.82}px system-ui, sans-serif`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText("GRX Relo", x + size + gap, y + size * 0.54);
  g.fillStyle = BRAND.muted;
  g.font = `600 ${size * 0.34}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.fillText("REMOVALS · STORAGE · LONDON → SYDNEY", w / 2, y + size * 1.45);
  return canvas;
}

/** The rear doors: the badge above a door split. */
function rearTexture(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * PX_PER_M);
  canvas.height = Math.round(height * PX_PER_M);
  const g = canvas.getContext("2d")!;
  const [w, h] = [canvas.width, canvas.height];
  g.fillStyle = PALETTE.truckBody;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#e4e5ef";
  g.fillRect(w / 2 - 2, 0, 4, h);
  g.fillStyle = BRAND.accent;
  g.fillRect(0, h * 0.86, w, h * 0.14);
  badge(g, w / 2 - h * 0.11, h * 0.2, h * 0.22);
  return canvas;
}

function toTexture(canvas: HTMLCanvasElement) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * The company livery on a truck's box body, `size` long, high and wide and
 * centred on `centre`: the brand on both sides and the rear doors. Painted
 * just proud of the body, so it never fights it for depth.
 */
export function TruckLivery({ centre, size: [length, height, width] }: { centre: Vec3; size: Vec3 }) {
  const side = useMemo(() => toTexture(sideTexture(length, height)), [length, height]);
  const rear = useMemo(() => toTexture(rearTexture(width, height)), [width, height]);
  useEffect(
    () => () => {
      side.dispose();
      rear.dispose();
    },
    [side, rear],
  );
  const [x, y, z] = centre;
  const proud = 0.012;
  return (
    <>
      {[1, -1].map((s) => (
        <mesh key={s} position={[x, y, z + s * (width / 2 + proud)]} rotation={[0, s === 1 ? 0 : Math.PI, 0]} raycast={() => null}>
          <planeGeometry args={[length, height]} />
          <meshStandardMaterial map={side} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[x - length / 2 - proud, y, z]} rotation={[0, -Math.PI / 2, 0]} raycast={() => null}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial map={rear} roughness={0.9} />
      </mesh>
    </>
  );
}
