"use client";

import { useMemo } from "react";
import { fillStats } from "@/domain/consolidation";
import { upcomingContainers } from "@/domain/kpis";
import { CONTAINER_COLOUR, TINT_COLOUR } from "@/scene/palette";
import { useDepot } from "@/store/provider";
import { formatCountdown, formatNumber, formatSimDay } from "../format";
import { Card, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";

/** The floating cards of the Load Planner preset (PRD §5). The full planner arrives with #10. */
export function LoadPlannerCards() {
  const active = useDepot((s) => s.ui.activePreset === "load-planner");
  if (!active) return null;

  return (
    <div className="absolute top-24 right-[68px] z-10">
      <ContainerBayCard />
    </div>
  );
}

/** The two containers in the bay: sailing, cut-off, fill and limits. */
function ContainerBayCard() {
  const depot = useDepot((s) => s.depot);
  const bay = useMemo(
    () =>
      upcomingContainers(depot)
        .slice(0, CONTAINER_COLOUR.length)
        .map((c) => ({ ...c, fill: fillStats(depot, c.container.id) })),
    [depot],
  );

  return (
    <Card className="w-80 p-4">
      <CardTitle aside="London Gateway → Sydney">Container bay</CardTitle>
      <ul className="mt-3 flex flex-col gap-2">
        {bay.map(({ container, sailing, fill }, i) => (
          <li key={container.id} className="rounded-xl border border-line/70 bg-white/80 px-3 py-2.5 text-[13px]">
            <div className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: CONTAINER_COLOUR[i] }} />
              <span className="flex-1 font-semibold">{container.id}</span>
              <span className="text-sm font-bold tabular-nums">{Math.round(fill.fillPct)}%</span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">
              {sailing.vessel} · sails {formatSimDay(sailing.sailsAt)} · cut-off in{" "}
              {formatCountdown(sailing.cutoffAt - depot.simTime)}
            </p>
            <div className="mt-2">
              <HatchProgress value={fill.fillPct / 100} size="sm" label={`${container.id} fill`} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-muted tabular-nums">
              <span>
                {fill.positionsUsed}/{container.positions} positions
              </span>
              <span>
                {formatNumber(fill.grossKg)} / {formatNumber(container.maxPayloadKg)} kg
              </span>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-center gap-2 text-[11px] text-muted">
        <span
          className="size-2.5 rounded-[3px] border"
          style={{ background: `${TINT_COLOUR.allocated}73`, borderColor: TINT_COLOUR.allocated }}
        />
        Allocated vaults show inside as planned positions until loaded.
      </p>
    </Card>
  );
}
