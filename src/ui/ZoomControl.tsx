"use client";

import { Minus, Plus } from "lucide-react";
import { useDepot } from "@/store/provider";
import { Card } from "./primitives/Card";

/** One click of + or −: a tenth of the zoom range. */
const STEP = 0.1;

/** The right-hand zoom slider with + and − buttons (PRD §5); it and the mouse wheel move the camera alike. */
export function ZoomControl() {
  const zoom = useDepot((s) => s.ui.zoom);
  const setZoom = useDepot((s) => s.setZoom);
  const ready = zoom !== null;

  return (
    <div className="absolute top-1/2 right-4 z-10 flex -translate-y-1/2 flex-col items-center gap-2">
      <Card skeleton={false} className="flex h-44 w-11 items-center justify-center py-3">
        <input
          type="range"
          aria-label="Zoom"
          min={0}
          max={1}
          step={0.01}
          value={zoom ?? 0}
          disabled={!ready}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="h-full w-2 cursor-pointer accent-accent [direction:rtl] [writing-mode:vertical-lr] disabled:cursor-default"
        />
      </Card>
      {[
        { label: "Zoom in", icon: Plus, delta: STEP },
        { label: "Zoom out", icon: Minus, delta: -STEP },
      ].map(({ label, icon: Icon, delta }) => (
        <Card key={label} skeleton={false} className="rounded-full">
          <button
            type="button"
            aria-label={label}
            disabled={!ready}
            onClick={() => setZoom((zoom ?? 0) + delta)}
            className="flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-canvas/80 disabled:text-muted"
          >
            <Icon size={18} />
          </button>
        </Card>
      ))}
    </div>
  );
}
