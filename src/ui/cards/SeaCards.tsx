"use client";

import { Ship } from "lucide-react";
import { useMemo } from "react";
import { onTheWater } from "@/domain/sea";
import { useDepot } from "@/store/provider";
import { formatSimDay } from "../format";
import { Card, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";

/** The floating cards of the Sea tracking preset (PRD §5). The route map arrives with #11. */
export function SeaCards() {
  const active = useDepot((s) => s.ui.activePreset === "sea");
  if (!active) return null;

  return (
    <div className="absolute top-24 right-[68px] z-10">
      <OnTheWaterCard />
    </div>
  );
}

/** Containers at sea, nearest arrival first, with how far along the voyage each one is. */
function OnTheWaterCard() {
  const depot = useDepot((s) => s.depot);
  const voyages = useMemo(() => onTheWater(depot), [depot]);

  return (
    <Card className="w-80 p-4">
      <CardTitle aside="London Gateway → Sydney">On the water</CardTitle>
      {voyages.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No containers at sea.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {voyages.map((v) => (
            <li key={v.containerId} className="rounded-xl border border-line/70 bg-white/80 px-3 py-2 text-[13px]">
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#e6f5fd] text-transit">
                  <Ship size={15} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="font-semibold">{v.containerId}</span>
                  <span className="truncate text-[11px] text-muted">
                    {v.vessel} · {v.voyage}
                  </span>
                </span>
                <span className="flex flex-col text-right text-[11px] leading-tight text-muted">
                  <span>ETA</span>
                  <span className="font-semibold whitespace-nowrap text-ink">{formatSimDay(v.etaAt)}</span>
                </span>
              </div>
              <div className="mt-2">
                <HatchProgress value={v.progress} size="sm" tone="transit" label={`${v.containerId} voyage progress`} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
