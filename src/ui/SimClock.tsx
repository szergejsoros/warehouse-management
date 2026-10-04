"use client";

import { Clock, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { SIM_SPEEDS } from "@/store/depot-store";
import { useDepot } from "@/store/provider";
import { formatSimDay, formatSimTime } from "./format";
import { Card } from "./primitives/Card";
import { useSimTicker } from "./useSimTicker";

const iconButton = "rounded-lg p-2 text-muted hover:bg-canvas/70 hover:text-ink";

/** Sim clock control: readout, play/pause, 1× / 10× / 60×, +1 day and Reset demo (PRD §5, §6.6). */
export function SimClock() {
  useSimTicker();
  const simTime = useDepot((s) => s.depot.simTime);
  const { playing, speed } = useDepot((s) => s.clock);
  const play = useDepot((s) => s.play);
  const pause = useDepot((s) => s.pause);
  const setSpeed = useDepot((s) => s.setSpeed);
  const skipDay = useDepot((s) => s.skipDay);
  const resetDemo = useDepot((s) => s.resetDemo);

  return (
    <Card className="flex shrink-0 items-center gap-1 pr-1.5 pl-3">
      <Clock size={16} className={playing ? "text-accent" : "text-muted"} />
      <span className="ml-1.5 flex w-[62px] flex-col leading-tight" aria-live="off">
        <span className="text-[11px] whitespace-nowrap text-muted">{formatSimDay(simTime)}</span>
        <span className="text-[15px] font-bold tabular-nums">{formatSimTime(simTime)}</span>
      </span>
      <button
        type="button"
        onClick={playing ? pause : play}
        aria-label={playing ? "Pause sim clock" : "Play sim clock"}
        title={playing ? "Pause" : "Play"}
        className={`flex size-8 items-center justify-center rounded-lg ${
          playing ? "bg-accent-soft text-accent" : "bg-accent text-white shadow-[0_6px_14px_-6px_var(--color-accent)]"
        }`}
      >
        {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
      </button>
      <div role="group" aria-label="Sim speed" className="ml-1 flex rounded-lg bg-canvas/70 p-0.5">
        {SIM_SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSpeed(s)}
            aria-pressed={speed === s}
            title={`${s} sim minute${s === 1 ? "" : "s"} per second`}
            className={`rounded-md px-1.5 py-1 text-xs font-semibold tabular-nums ${
              speed === s ? "bg-white text-accent shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            {s}×
          </button>
        ))}
      </div>
      <button type="button" onClick={skipDay} title="+1 day" aria-label="Skip ahead one day" className={iconButton}>
        <span className="flex items-center gap-0.5 text-xs font-semibold">
          <SkipForward size={14} />
          1d
        </span>
      </button>
      <span className="mx-0.5 h-7 w-px bg-line" />
      <button type="button" onClick={resetDemo} title="Reset demo" aria-label="Reset demo" className={iconButton}>
        <RotateCcw size={16} />
      </button>
    </Card>
  );
}
