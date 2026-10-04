"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

// WebGL has no server render: the HUD and the static placeholder paint first, the world loads after.
const World = dynamic(() => import("./World"), { ssr: false });

/** The 3D world, faded in over the placeholder once its canvas is up. */
export function Scene({ className = "" }: { className?: string }) {
  const [ready, setReady] = useState(false);
  return (
    <div
      className={`transition-opacity duration-700 ease-out ${ready ? "opacity-100" : "opacity-0"} ${className}`}
    >
      <World onReady={() => setReady(true)} />
    </div>
  );
}
