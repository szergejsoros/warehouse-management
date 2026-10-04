"use client";

import { Timer } from "lucide-react";
import { useMemo } from "react";
import { fillStats } from "@/domain/consolidation";
import { nextSailing } from "@/domain/kpis";
import { useDepot } from "@/store/provider";
import { formatCountdown, formatNumber, formatSimDay, formatSimTime } from "../format";
import { Card, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";

/** The next sailing's container: fill, limits and cut-off countdown (PRD §5, Overview). */
export function NextSailingCard() {
  const depot = useDepot((s) => s.depot);
  const next = useMemo(() => {
    const found = nextSailing(depot);
    return found && { ...found, fill: fillStats(depot, found.container.id) };
  }, [depot]);

  if (!next) {
    return (
      <Card className="w-72 p-4">
        <CardTitle>Next sailing</CardTitle>
        <p className="mt-3 text-sm text-muted">No open container on an upcoming sailing.</p>
      </Card>
    );
  }

  const { container, sailing, fill } = next;
  return (
    <Card className="w-72 p-4">
      <CardTitle aside={`${sailing.vessel} · ${sailing.voyage}`}>Next sailing</CardTitle>
      <div className="relative mt-2 rounded-xl bg-gradient-to-b from-[#eef0fb] to-[#e2e4f3] px-3 pt-7 pb-2">
        <span className="absolute top-2 left-1/2 -translate-x-1/2 rounded-full border-2 border-accent bg-white px-2.5 py-0.5 text-xs font-bold text-ink shadow-card tabular-nums">
          {Math.round(fill.fillPct)}%
        </span>
        <ContainerIllustration used={fill.positionsUsed} positions={container.positions} />
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <span className="text-sm font-bold">{container.id}</span>
        <span className="text-xs text-muted tabular-nums">
          {fill.positionsUsed}/{container.positions} positions
        </span>
      </div>
      <div className="mt-2">
        <HatchProgress value={fill.fillPct / 100} label={`${container.id} fill`} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted tabular-nums">
        <span>
          {formatNumber(fill.cargoM3)} / {container.nominalM3} m³
        </span>
        <span>
          {formatNumber(fill.grossKg)} / {formatNumber(container.maxPayloadKg)} kg
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-line/70 bg-white/80 px-3 py-2">
        <Timer size={15} className="text-accent" />
        <span className="flex flex-1 flex-col leading-tight">
          <span className="text-[11px] text-muted">Cut-off in</span>
          <span className="text-sm font-bold tabular-nums">{formatCountdown(sailing.cutoffAt - depot.simTime)}</span>
        </span>
        <span className="flex flex-col text-right leading-tight">
          <span className="text-[11px] text-muted">Sails</span>
          <span className="text-xs font-semibold whitespace-nowrap">
            {formatSimDay(sailing.sailsAt)} {formatSimTime(sailing.sailsAt)}
          </span>
        </span>
      </div>
    </Card>
  );
}

// Isometric projection of a 40ft box, in container units (length 12, width 2.4, height 2.6).
const L = 12;
const D = 2.4;
const HGT = 2.6;
const S = 15;
const COS = Math.cos(Math.PI / 6) * S;
const SIN = Math.sin(Math.PI / 6) * S;
const OX = D * COS + 4;
const OY = HGT * S + 4;
const iso = (x: number, y: number, z: number) => `${OX + (x - y) * COS},${OY + (x + y) * SIN - z * S}`;
const quad = (...pts: [number, number, number][]) => pts.map((p) => iso(...p)).join(" ");

/** A cut-away 40HC seen from above: one cell per vault position, filled cells in use. */
function ContainerIllustration({ used, positions }: { used: number; positions: number }) {
  const width = OX + L * COS + 4;
  const height = OY + (L + D) * SIN + 4;
  const perRow = positions / 2;
  const cell = L / perRow;
  const ribs = Array.from({ length: Math.floor(L / 0.6) - 1 }, (_, i) => (i + 1) * 0.6);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto block h-24 w-auto" aria-hidden>
      {/* Long side and door end */}
      <polygon points={quad([0, D, 0], [L, D, 0], [L, D, HGT], [0, D, HGT])} fill="#d9dcef" />
      {ribs.map((x) => (
        <polyline key={x} points={quad([x, D, 0.15], [x, D, HGT - 0.15])} stroke="#c3c7e2" strokeWidth={1} />
      ))}
      <polygon points={quad([L, 0, 0], [L, D, 0], [L, D, HGT], [L, 0, HGT])} fill="#c7cbe6" />
      <polyline points={quad([L, D / 2, 0.1], [L, D / 2, HGT - 0.1])} stroke="#b1b6da" strokeWidth={1} />
      {/* Open top: the floor, and one cell per vault position */}
      <polygon points={quad([0, 0, HGT], [L, 0, HGT], [L, D, HGT], [0, D, HGT])} fill="#f7f7fd" stroke="#c7cbe6" />
      {Array.from({ length: positions }, (_, i) => {
        const row = Math.floor(i / perRow);
        const col = i % perRow;
        const x0 = col * cell + 0.15;
        const y0 = row * (D / 2) + 0.12;
        const x1 = x0 + cell - 0.3;
        const y1 = y0 + D / 2 - 0.24;
        return (
          <polygon
            key={i}
            points={quad([x0, y0, HGT], [x1, y0, HGT], [x1, y1, HGT], [x0, y1, HGT])}
            fill={i < used ? "var(--color-accent)" : "#e6e6f5"}
            opacity={i < used ? 0.9 : 1}
          />
        );
      })}
    </svg>
  );
}
