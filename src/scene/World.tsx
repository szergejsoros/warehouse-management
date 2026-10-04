"use client";

import { Canvas } from "@react-three/fiber";
import { useRef, useState } from "react";
import { Object3D } from "three";
import { useDepot } from "@/store/provider";
import { CameraRig } from "./CameraRig";
import { ContainerBay } from "./ContainerBay";
import { Depot } from "./Depot";
import { Forklift } from "./Forklift";
import { SITE } from "./layout";
import { PALETTE } from "./palette";
import { ReceivingSlots } from "./ReceivingSlots";
import { River, Ships } from "./Ships";
import { CLICK_TOLERANCE, Vaults } from "./Vaults";
import { OVERVIEW_VIEW } from "./views";
import { Yard } from "./Yard";

const SITE_CENTRE = [(SITE.x0 + SITE.x1) / 2, 0, (SITE.z0 + SITE.z1) / 2] as const;

/**
 * The one continuous 3D world behind the HUD (PRD §5). Client-only: load it
 * through `Scene`, never import it into a server component.
 */
export default function World({ onReady }: { onReady: () => void }) {
  const selectVault = useDepot((s) => s.selectVault);
  const select = useDepot((s) => s.select);
  const pointerDown = useRef({ x: 0, y: 0 });
  // The sun aims at the middle of the site so its shadow box covers depot, yard and bay alike.
  const [sunTarget] = useState(() => {
    const target = new Object3D();
    target.position.set(...SITE_CENTRE);
    return target;
  });

  return (
    <Canvas
      dpr={[1, 2]}
      frameloop="demand"
      // three r18x dropped PCFSoftShadowMap and falls back to PCF with a warning; ask for PCF outright.
      shadows="percentage"
      camera={{ fov: 35, near: 0.5, far: 600, position: OVERVIEW_VIEW.position }}
      onCreated={onReady}
      onPointerDown={(e) => (pointerDown.current = { x: e.clientX, y: e.clientY })}
      onPointerMissed={(e) => {
        // A drag that orbits the camera is not a click on empty space.
        const moved = Math.hypot(e.clientX - pointerDown.current.x, e.clientY - pointerDown.current.y);
        if (moved > CLICK_TOLERANCE) return;
        selectVault(null);
        select(null);
      }}
    >
      <color attach="background" args={[PALETTE.canvas]} />
      <hemisphereLight args={["#ffffff", "#c9cce0", 1.6]} />
      <primitive object={sunTarget} />
      <directionalLight
        target={sunTarget}
        position={[SITE_CENTRE[0] + 40, 80, SITE_CENTRE[2] + 20]}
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
      <ReceivingSlots />
      <Yard />
      <ContainerBay />
      <Forklift />
      <River />
      <Ships />
      <CameraRig />
    </Canvas>
  );
}
