"use client";

import { Clock, RotateCcw } from "lucide-react";
import { useDepot } from "@/store/provider";
import { formatSimDay, formatSimTime } from "./format";
import { Card } from "./primitives/Card";

/** Sim clock readout. Play/pause and speed controls arrive with the sim clock ticket. */
export function SimClock() {
  const simTime = useDepot((s) => s.depot.simTime);
  const resetDemo = useDepot((s) => s.resetDemo);

  return (
    <Card className="flex shrink-0 items-center gap-1 pr-1.5 pl-3">
      <Clock size={16} className="text-accent" />
      <span className="ml-1.5 flex flex-col leading-tight" aria-live="off">
        <span className="text-[11px] whitespace-nowrap text-muted">{formatSimDay(simTime)}</span>
        <span className="text-[15px] font-bold tabular-nums">{formatSimTime(simTime)}</span>
      </span>
      <span className="mx-1.5 h-7 w-px bg-line" />
      <button
        type="button"
        onClick={resetDemo}
        title="Reset demo"
        aria-label="Reset demo"
        className="rounded-lg p-2 text-muted hover:bg-canvas/70 hover:text-ink"
      >
        <RotateCcw size={16} />
      </button>
    </Card>
  );
}
