"use client";

import { Ship } from "lucide-react";
import { useMemo } from "react";
import { DESTINATION, ROUTE, ROUTE_PORTS, routePosition, trackedShips, type LonLat, type Voyage } from "@/domain/sea";
import { SELECTION_COLOUR } from "@/scene/palette";
import { useDepot } from "@/store/provider";
import { formatSimDay } from "../format";
import { Card, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";
import { LANDMASSES, MAP_BOUNDS } from "./seaMap";

/** The floating cards of the Sea tracking preset (PRD §5): the route map, and the list of containers at sea. Read-only. */
export function SeaCards() {
  const active = useDepot((s) => s.ui.activePreset === "sea");
  const depot = useDepot((s) => s.depot);
  const voyages = useMemo(() => trackedShips(depot), [depot]);
  // The ship selected, here or on the river.
  const picked = useDepot((s) => (s.ui.selected?.kind === "ship" ? s.ui.selected.containerId : null));
  const select = useDepot((s) => s.select);
  if (!active) return null;
  const onPick = (containerId: string) => select({ kind: "ship", containerId });

  return (
    <>
      <div className="absolute top-24 right-[68px] z-10 flex flex-col gap-3">
        <OnTheWaterCard voyages={voyages} picked={picked} onPick={onPick} />
        <RouteMapCard voyages={voyages} picked={picked} onPick={onPick} />
      </div>
    </>
  );
}

/** The map fills the 320px card inside its padding, one viewBox unit to a pixel. */
const MAP_WIDTH = 288;
const MAP_HEIGHT = (MAP_WIDTH * (MAP_BOUNDS.lat1 - MAP_BOUNDS.lat0)) / (MAP_BOUNDS.lon1 - MAP_BOUNDS.lon0);

/** A point's place on the map: a plain equirectangular projection of `MAP_BOUNDS`. */
function project([lon, lat]: LonLat): [x: number, y: number] {
  const { lon0, lon1, lat0, lat1 } = MAP_BOUNDS;
  return [((lon - lon0) / (lon1 - lon0)) * MAP_WIDTH, ((lat1 - lat) / (lat1 - lat0)) * MAP_HEIGHT];
}

const toPoints = (ring: LonLat[]) => ring.map((p) => project(p).map((v) => v.toFixed(1)).join(",")).join(" ");

/** The ports labelled on the map; Gibraltar and Port Said stay unlabelled turning points. */
const LABELLED_PORTS = new Set(["London Gateway", "Suez", "Cape Leeuwin", "Sydney"]);

/** The track from London Gateway as far as `progress` (0–1) along it: the selected ship's wake. */
function sailedSoFar(progress: number): LonLat[] {
  const steps = 240;
  return Array.from({ length: Math.ceil(steps * progress) + 1 }, (_, i) => routePosition(Math.min(i / steps, progress)));
}

interface ShipsProps {
  voyages: Voyage[];
  /** The selected ship's container, if any. */
  picked: string | null;
  onPick: (containerId: string) => void;
}

/**
 * London Gateway → Suez → Sydney, with each ship at sea where its voyage has
 * got to by sim time. The selected ship stands out, with its wake from London
 * and its ETA; click a ship to select it.
 */
function RouteMapCard({ voyages, picked, onPick }: ShipsProps) {
  const pickedVoyage = voyages.find((v) => v.containerId === picked);
  return (
    <Card className="w-80 p-4">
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
          // Labels near the map's right edge sit to the left of their port.
          const right = x < MAP_WIDTH * 0.7;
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
        {pickedVoyage && (
          <polyline
            points={toPoints(sailedSoFar(pickedVoyage.progress))}
            fill="none"
            stroke={SELECTION_COLOUR}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {/* The selected ship last, so it sits on top. */}
        {[...voyages.filter((v) => v !== pickedVoyage), ...(pickedVoyage ? [pickedVoyage] : [])].map((v) => {
          const [x, y] = project(v.position);
          const isPicked = v === pickedVoyage;
          return (
            <g
              key={v.containerId}
              transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
              className="cursor-pointer"
              onClick={() => onPick(v.containerId)}
            >
              <title>{`${v.containerId} · ${v.vessel} · ETA ${formatSimDay(v.etaAt)}`}</title>
              {isPicked && (
                <circle r={10} fill="none" stroke={SELECTION_COLOUR} strokeWidth={2}>
                  <animate attributeName="r" values="10;24" dur="1.6s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.8;0" dur="1.6s" repeatCount="indefinite" />
                </circle>
              )}
              <circle
                r={isPicked ? 10 : 8}
                fill={isPicked ? SELECTION_COLOUR : "var(--color-transit)"}
                stroke="white"
                strokeWidth={isPicked ? 2.2 : 1.5}
              />
              <Ship x={-4.5} y={-4.5} size={9} color="white" strokeWidth={2.4} />
              {isPicked ? (
                <MapCallout voyage={v} />
              ) : (
                <text y={17} textAnchor="middle" className="fill-ink text-[9px] font-semibold">
                  {v.containerId.replace("GRXU-", "")}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-2 text-[11px] text-muted">
        Ships move along the track as the sim clock runs. Click a ship, here or on the river, to follow it.
      </p>
    </Card>
  );
}

const CALLOUT = { width: 168, height: 34 };

/** The selected ship's id and ETA in a small card beside it, kept on the map. */
function MapCallout({ voyage }: { voyage: Voyage }) {
  const [x, y] = project(voyage.position);
  const cx = x + 16 + CALLOUT.width > MAP_WIDTH ? -16 - CALLOUT.width : 16;
  const cy = Math.min(Math.max(-CALLOUT.height / 2, 4 - y), MAP_HEIGHT - 4 - CALLOUT.height - y);
  return (
    <g transform={`translate(${cx} ${cy.toFixed(1)})`} pointerEvents="none">
      <rect width={CALLOUT.width} height={CALLOUT.height} rx={7} fill="white" stroke={SELECTION_COLOUR} strokeWidth={1.4} />
      <text x={8} y={14} className="fill-ink text-[10px] font-bold">
        {voyage.containerId} · {voyage.vessel}
      </text>
      <text x={8} y={27} className="fill-muted text-[9.5px]">
        ETA {DESTINATION.port} {formatSimDay(voyage.etaAt)}
      </text>
    </g>
  );
}

/** Containers at sea, nearest arrival first, with how far along the voyage each one is; click one to select its ship. */
function OnTheWaterCard({ voyages, picked, onPick }: ShipsProps) {
  return (
    <Card className="w-80 p-4">
      <CardTitle aside="London Gateway → Sydney">On the water</CardTitle>
      {voyages.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No containers at sea.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {voyages.map((v) => (
            <li key={v.containerId}>
              <button
                type="button"
                aria-pressed={v.containerId === picked}
                onClick={() => onPick(v.containerId)}
                className={`block w-full rounded-xl border px-3 py-2 text-left text-[13px] transition-colors ${
                  v.containerId === picked
                    ? "border-accent/70 bg-white shadow-sm ring-2 ring-accent/25"
                    : "border-line/70 bg-white/80 hover:border-accent/40"
                }`}
              >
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
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
