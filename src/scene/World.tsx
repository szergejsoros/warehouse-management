"use client";

import { Canvas } from "@react-three/fiber";
import { useRef } from "react";
import { useDepot } from "@/store/provider";
import { CameraRig, OVERVIEW_VIEW } from "./CameraRig";
import { Depot } from "./Depot";
import { PALETTE } from "./palette";
import { CLICK_TOLERANCE, Vaults } from "./Vaults";

/**
 * The one continuous 3D world behind the HUD (PRD §5). Client-only: load it
 * through `Scene`, never import it into a server component.
 */
export default function World({ onReady }: { onReady: () => void }) {
  const selectVault = useDepot((s) => s.selectVault);
  const pointerDown = useRef({ x: 0, y: 0 });

  return (
    <Canvas
      dpr={[1, 2]}
      frameloop="demand"
      shadows
      camera={{ fov: 35, near: 0.5, far: 600, position: OVERVIEW_VIEW.position }}
      onCreated={onReady}
      onPointerDown={(e) => (pointerDown.current = { x: e.clientX, y: e.clientY })}
      onPointerMissed={(e) => {
        // A drag that orbits the camera is not a click on empty space.
        const moved = Math.hypot(e.clientX - pointerDown.current.x, e.clientY - pointerDown.current.y);
        if (moved <= CLICK_TOLERANCE) selectVault(null);
      }}
    >
      <color attach="background" args={[PALETTE.canvas]} />
      <hemisphereLight args={["#ffffff", "#c9cce0", 1.6]} />
      <directionalLight
        position={[60, 80, 40]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-bias={-0.0005}
      />
      <Depot />
      <Vaults />
      <CameraRig />
    </Canvas>
  );
}
