"use client";

import { Truck as TruckIcon, Users, Warehouse } from "lucide-react";
import { useMemo } from "react";
import { crewsToday, dockStatus, isAway, trucksToday, type Run, type TruckPhase, type TruckToday } from "@/domain/fleet";
import { useDepot } from "@/store/provider";
import { formatNumber, formatSimDay, formatSimTime, plural } from "../format";
import { Card, CardTitle } from "../primitives/Card";

/** The floating cards of the Yard / Fleet preset (PRD §5). */
export function YardCards() {
  const active = useDepot((s) => s.ui.activePreset === "yard");
  if (!active) return null;

  return (
    <>
      <div className="absolute top-24 right-[68px] z-10">
        <TrucksAndCrewsCard />
      </div>
      <div className="absolute bottom-4 left-[84px] z-10">
        <DockStatusCard />
      </div>
    </>
  );
}

const timeWindow = (r: Run) => `${formatSimTime(r.start)}–${formatSimTime(r.end)}`;

/** Truck icon: solid while away on a collection, tinted with runs still to do today, grey otherwise. */
const truckIconTone = (truck: TruckToday) =>
  isAway(truck.phase) ? "bg-accent text-white" : truck.runs.length ? "bg-accent-soft text-accent" : "bg-canvas text-muted";

/** Where the truck is, in step with the 3D trip. */
function whereabouts(phase: TruckPhase): string {
  switch (phase.kind) {
    case "in-yard":
      return "In the yard";
    case "leaving":
      return "Leaving the yard";
    case "out":
      return `Out · back ${formatSimTime(phase.run.end)}`;
    case "returning":
      return "Returning";
    case "at-dock":
      return `Unloading at dock ${phase.dock}`;
    case "reparking":
      return "Parking";
  }
}

/** Each truck's collections today with the crew on it, then which crews are rostered or free. */
function TrucksAndCrewsCard() {
  const depot = useDepot((s) => s.depot);
  const trucks = useMemo(() => trucksToday(depot), [depot]);
  const crews = useMemo(() => crewsToday(depot), [depot]);
  const runs = trucks.reduce((n, t) => n + t.runs.length, 0);

  return (
    <Card className="w-80 p-4">
      <CardTitle aside={`${plural(runs, "run")} · ${formatSimDay(depot.simTime)}`}>Trucks and crews today</CardTitle>
      <ul className="mt-3 flex flex-col gap-1.5">
        {trucks.map((truck) => (
          <li key={truck.id} className="rounded-xl border border-line/70 bg-white/80 px-3 py-2 text-[13px]">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${truckIconTone(truck)}`}
              >
                <TruckIcon size={15} />
              </span>
              <span className="flex flex-1 flex-col leading-tight">
                <span className="font-semibold">
                  {truck.id} <span className="font-medium text-muted">· {truck.reg}</span>
                </span>
                <span className="text-[11px] text-muted">
                  {truck.kind} · {formatNumber(truck.capacityM3)} m³
                </span>
              </span>
              <span
                className={`text-right text-[11px] whitespace-nowrap tabular-nums ${
                  isAway(truck.phase) ? "font-semibold text-accent" : "text-muted"
                }`}
              >
                {whereabouts(truck.phase)}
              </span>
            </div>
            {truck.runs.map((run) => (
              <div
                key={run.jobRef}
                title={`${run.jobRef} · ${run.customer}`}
                className="mt-1.5 flex items-center gap-2 pl-[38px] text-[11px] whitespace-nowrap tabular-nums"
              >
                <span className="rounded-md bg-accent px-1.5 py-px font-semibold text-white">Crew {run.crewId}</span>
                <span className="font-medium">{timeWindow(run)}</span>
                <span className="min-w-0 truncate text-muted">{run.suburb}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
      <h3 className="mt-4 text-xs font-semibold text-muted">Crews</h3>
      <ul className="mt-2 grid grid-cols-5 gap-1.5">
        {crews.map((crew) => {
          const busy = crew.runs.length > 0;
          return (
            <li
              key={crew.id}
              title={`Crew ${crew.id}: ${crew.lead} + ${crew.size - 1}`}
              className={`flex flex-col items-center rounded-xl border px-1 py-1.5 text-center leading-tight ${
                busy ? "border-accent/40 bg-accent-soft" : "border-line/70 bg-white/80"
              }`}
            >
              <span className="text-sm font-bold">{crew.id}</span>
              <span className="flex items-center gap-0.5 text-[10px] text-muted">
                <Users size={10} />
                {crew.size}
              </span>
              <span className={`mt-0.5 text-[10px] font-semibold ${busy ? "text-accent" : "text-ok"}`}>
                {busy ? crew.runs.map((r) => r.truckId).join(", ") : "Free"}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** What stands at each loading dock, and how many collected jobs wait for one. */
function DockStatusCard() {
  const depot = useDepot((s) => s.depot);
  const { docks, queued } = useMemo(() => dockStatus(depot), [depot]);

  return (
    <Card className="w-72 p-4">
      <CardTitle aside={queued > 0 ? `${queued} waiting for a dock` : "Loading docks"}>Dock status</CardTitle>
      <ul className="mt-3 flex flex-col gap-1.5">
        {docks.map(({ dock, job }) => (
          <li
            key={dock}
            className="flex items-center gap-2.5 rounded-xl border border-line/70 bg-white/80 px-3 py-2 text-[13px]"
          >
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${
                job ? "bg-[#fdeee2] text-warn" : "bg-[#eef7e0] text-ok"
              }`}
            >
              <Warehouse size={15} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="font-semibold">Dock {dock}</span>
              <span className="truncate text-[11px] text-muted">
                {job ? `${job.ref} · ${job.customer}` : "Free"}
              </span>
            </span>
            {job && (
              <span className="text-right text-[11px] whitespace-nowrap text-muted tabular-nums">
                {plural(job.vaultCount, "vault")} to receive
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
