"use client";

import dynamic from "next/dynamic";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Card } from "@/ui/primitives/Card";

// WebGL has no server render: the HUD and the static placeholder paint first, the world loads after.
const World = dynamic(() => import("./World"), { ssr: false });

/** The 3D world, faded in over the placeholder once its canvas is up. */
export function Scene({ className = "" }: { className?: string }) {
  const [ready, setReady] = useState(false);
  return (
    <>
      <div
        className={`transition-opacity duration-700 ease-out ${ready ? "opacity-100" : "opacity-0"} ${className}`}
      >
        <World onReady={() => setReady(true)} />
      </div>
      {!ready && (
        <Card
          skeleton={false}
          role="status"
          className="absolute top-24 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-muted"
        >
          <LoaderCircle size={14} className="animate-spin text-accent" />
          Loading the 3D depot…
        </Card>
      )}
    </>
  );
}
