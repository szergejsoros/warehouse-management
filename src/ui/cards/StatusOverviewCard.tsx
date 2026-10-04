"use client";

import { useMemo, useState } from "react";
import { JOB_STAGES, jobsByStage } from "@/domain/overview";
import { JOB_STATUS_LABEL, type JobStatus } from "@/domain/types";
import { useDepot } from "@/store/provider";
import { Card, CardTitle } from "../primitives/Card";

/** One colour per lifecycle stage, from the status palette (PRD §5). */
const STAGE_COLOR: Record<JobStatus, string> = {
  booked: "#cfcfe6",
  "collection-scheduled": "var(--color-transit)",
  collected: "var(--color-warn)",
  "in-warehouse": "var(--color-accent)",
  allocated: "#b3b1fb",
  loaded: "#3e3bb5",
  sailed: "var(--color-ok)",
};

/** Legend labels short enough for two columns. */
const STAGE_LABEL: Record<JobStatus, string> = { ...JOB_STATUS_LABEL, "collection-scheduled": "Scheduled" };

/** Jobs by lifecycle stage as one stacked bar (PRD §5, Overview). */
export function StatusOverviewCard() {
  const depot = useDepot((s) => s.depot);
  const counts = useMemo(() => jobsByStage(depot), [depot]);
  const total = depot.jobs.length;
  const [focus, setFocus] = useState<JobStatus>("in-warehouse");
  const shown = JOB_STAGES.filter((s) => counts[s] > 0);

  // Centre of the focused segment, for the callout above the bar.
  let before = 0;
  for (const s of shown) {
    if (s === focus) break;
    before += counts[s];
  }
  const calloutPct = ((before + counts[focus] / 2) / total) * 100;

  return (
    <Card className="w-80 p-4">
      <CardTitle aside={`${total} jobs`}>Status Overview</CardTitle>
      <div className="relative mt-9">
        {counts[focus] > 0 && (
          <span
            className="absolute bottom-full mb-2 -translate-x-1/2 rounded-lg border border-line bg-white px-2 py-0.5 text-xs font-semibold whitespace-nowrap shadow-card tabular-nums transition-[left]"
            style={{ left: `clamp(24px, ${calloutPct}%, calc(100% - 24px))` }}
          >
            {counts[focus]}
          </span>
        )}
        <div className="flex h-3 gap-[3px]">
          {shown.map((stage) => (
            <span
              key={stage}
              role="img"
              aria-label={`${JOB_STATUS_LABEL[stage]}: ${counts[stage]}`}
              onMouseEnter={() => setFocus(stage)}
              className={`min-w-1.5 rounded-full transition-opacity ${focus === stage ? "" : "opacity-80"}`}
              style={{ flexGrow: counts[stage], background: STAGE_COLOR[stage] }}
            />
          ))}
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        {JOB_STAGES.map((stage) => (
          <li key={stage}>
            <button
              type="button"
              onMouseEnter={() => setFocus(stage)}
              onFocus={() => setFocus(stage)}
              className="flex w-full items-center gap-1.5 text-left text-muted hover:text-ink"
            >
              <span className="size-2 shrink-0 rounded-[2px]" style={{ background: STAGE_COLOR[stage] }} />
              <span className="flex-1 truncate">{STAGE_LABEL[stage]}</span>
              <span className="font-semibold text-ink tabular-nums">{counts[stage]}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
