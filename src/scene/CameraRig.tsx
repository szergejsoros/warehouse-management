"use client";

import { CameraControls } from "@react-three/drei";
import { useEffect, useRef } from "react";
import type { Preset } from "@/store/depot-store";
import { useDepot } from "@/store/provider";
import type { Vec3 } from "./layout";

interface View {
  position: Vec3;
  target: Vec3;
}

/** Where each sidebar preset puts the camera. Views looking at the yard, bay and sea arrive with #4. */
export const OVERVIEW_VIEW: View = { position: [92, 70, 82], target: [32, 0, 24] };

const VIEWS: Partial<Record<Preset, View>> = {
  overview: OVERVIEW_VIEW,
  warehouse: { position: [52, 36, 56], target: [20, 0, 14] },
};

/** Panels open over the scene and leave the camera where it is (PRD §5.1). */
const viewFor = (preset: Preset): View | null =>
  preset === "crews" || preset === "jobs" ? null : (VIEWS[preset] ?? OVERVIEW_VIEW);

/** Orbit/pan/zoom controls that fly smoothly to the active sidebar preset. */
export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const preset = useDepot((s) => s.ui.activePreset);
  const placed = useRef(false);

  useEffect(() => {
    const view = viewFor(preset);
    if (!view || !ref.current) return;
    // Jump on first mount; fly on every change after that.
    void ref.current.setLookAt(...view.position, ...view.target, placed.current);
    placed.current = true;
  }, [preset]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      smoothTime={0.7}
      draggingSmoothTime={0.12}
      minDistance={8}
      maxDistance={170}
      maxPolarAngle={Math.PI * 0.42}
    />
  );
}
