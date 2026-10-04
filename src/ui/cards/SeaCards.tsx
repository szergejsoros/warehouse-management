"use client";

import { Ship } from "lucide-react";
import { useMemo } from "react";
import { onTheWater, ROUTE, ROUTE_PORTS, type LonLat, type Voyage } from "@/domain/sea";
import { useDepot } from "@/store/provider";
import { formatSimDay } from "../format";
import { Card, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";
import { LANDMASSES, MAP_BOUNDS } from "./seaMap";

/** The floating cards of the Sea tracking preset (PRD §5): the route map, and the list of containers at sea. Read-only. */
export function SeaCards() {
  const active = useDepot((s) => s.ui.activePreset === "sea");
  const depot = useDepot((s) => s.depot);
  const voyages = useMemo(() => onTheWater(depot), [depot]);
  if (!active) return null;

  return (
    <>
      <div className="absolute top-24 right-[68px] z-10">
        <OnTheWaterCard voyages={voyages} />
      </div>
      <div className="absolute bottom-4 left-[84px] z-10">
        <RouteMapCard voyages={voyages} />
      </div>
    </>
  );
}

const MAP_WIDTH = 560;
const MAP_HEIGHT = (MAP_WIDTH * (MAP_BOUNDS.lat1 - MAP_BOUNDS.lat0)) / (MAP_BOUNDS.lon1 - MAP_BOUNDS.lon0);

/** A point's place on the map: a plain equirectangular projection of `MAP_BOUNDS`. */
function project([lon, lat]: LonLat): [x: number, y: number] {
  const { lon0, lon1, lat0, lat1 } = MAP_BOUNDS;
  return [((lon - lon0) / (lon1 - lon0)) * MAP_WIDTH, ((lat1 - lat) / (lat1 - lat0)) * MAP_HEIGHT];
}

const toPoints = (ring: LonLat[]) => ring.map((p) => project(p).map((v) => v.toFixed(1)).join(",")).join(" ");

/** The ports labelled on the map; Gibraltar and Port Said stay unlabelled turning points. */
const LABELLED_PORTS = new Set(["London Gateway", "Suez", "Cape Leeuwin", "Sydney"]);

/** London Gateway → Suez → Sydney, with each ship at sea where its voyage has got to by sim time. */
function RouteMapCard({ voyages }: { voyages: Voyage[] }) {
  return (
    <Card className="w-[592px] p-4">
      <CardTitle aside="Weekly service · ~45 days">Sea tracking</CardTitle>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT.toFixed(0)}`}
        className="mt-3 w-full rounded-xl border border-line/70 bg-[#eef7fd]"
        role="img"
        aria-label={`Route map, London Gateway to Sydney, with ${voyages.length} ships at sea`}
      >
        {LANDMASSES.map((ring, i) => (
          <polygon key={i} points={toPoints(ring)} fill="#f6f6fb" stroke="#d9dbea" strokeWidth={0.8} />
        ))}
        <polyline
          points={toPoints(ROUTE)}
          fill="none"
          stroke="var(--color-transit)"
          strokeWidth={1.6}
          strokeDasharray="5 4"
          strokeLinejoin="round"
        />
        {ROUTE_PORTS.filter((p) => LABELLED_PORTS.has(p.name)).map((port) => {
          const [x, y] = project(port.at);
          const right = port.name !== "Sydney";
          return (
            <g key={port.name}>
              <circle cx={x} cy={y} r={3.5} fill="white" stroke="var(--color-ink)" strokeWidth={1.4} />
              <text
                x={x + (right ? 7 : -7)}
                y={y + (port.name === "Cape Leeuwin" ? 12 : -6)}
                textAnchor={right ? "start" : "end"}
                className="fill-ink text-[10px] font-semibold"
              >
                {port.name}
              </text>
            </g>
          );
        })}
        {voyages.map((v) => {
          const [x, y] = project(v.position);
          return (
            <g key={v.containerId} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
              <title>{`${v.containerId} · ${v.vessel} · ETA ${formatSimDay(v.etaAt)}`}</title>
              <circle r={8} fill="var(--color-transit)" stroke="white" strokeWidth={1.5} />
              <Ship x={-4.5} y={-4.5} size={9} color="white" strokeWidth={2.4} />
              <text y={17} textAnchor="middle" className="fill-ink text-[9px] font-semibold">
                {v.containerId.replace("GRXU-", "")}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-2 text-[11px] text-muted">Ships move along the track as the sim clock runs. Hover a ship for its ETA.</p>
    </Card>
  );
}

/** Containers at sea, nearest arrival first, with how far along the voyage each one is. */
function OnTheWaterCard({ voyages }: { voyages: Voyage[] }) {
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
