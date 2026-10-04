"use client";

import { useId, useMemo } from "react";
import { shippingForecast } from "@/domain/overview";
import { useDepot } from "@/store/provider";
import { formatSimDate } from "../format";
import { Card, CardTitle } from "../primitives/Card";

const W = 288;
const H = 132;
const BASE = H - 18;
const TOP = 16;
const BAR = 22;
const PAIR_GAP = 4;
const SERIES = [
  { key: "inbound", label: "Inbound", color: "var(--color-transit)" },
  { key: "outbound", label: "Outbound", color: "var(--color-accent)" },
] as const;

/** Vaults inbound vs outbound per week, as hand-rolled SVG bars (PRD §5, §7). */
export function ShippingForecastCard() {
  const depot = useDepot((s) => s.depot);
  const weeks = useMemo(() => shippingForecast(depot), [depot]);
  const hatch = useId();
  const max = Math.max(8, ...weeks.flatMap((w) => [w.inbound, w.outbound]));
  const slot = W / weeks.length;

  return (
    <Card className="w-80 p-4">
      <CardTitle
        aside={
          <span className="flex items-center gap-2.5">
            {SERIES.map((s) => (
              <span key={s.key} className="flex items-center gap-1">
                <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </span>
        }
      >
        Shipping forecast
      </CardTitle>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 w-full"
        role="img"
        aria-label={weeks
          .map((w) => `Week of ${formatSimDate(w.weekStart)}: ${w.inbound} vaults in, ${w.outbound} out`)
          .join("; ")}
      >
        <defs>
          <pattern id={hatch} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1.5" height="5" fill="white" opacity="0.35" />
          </pattern>
        </defs>
        {weeks.map((week, i) => {
          const cx = slot * i + slot / 2;
          return (
            <g key={week.weekStart} opacity={week.current ? 1 : 0.5}>
              {week.current && (
                <rect
                  x={cx - BAR - PAIR_GAP / 2 - 6}
                  y={2}
                  width={BAR * 2 + PAIR_GAP + 12}
                  height={BASE + 2}
                  rx={10}
                  fill="var(--color-accent-soft)"
                  stroke="#d4d3fb"
                />
              )}
              {SERIES.map((s, j) => {
                const value = week[s.key];
                const h = Math.max(4, (value / max) * (BASE - TOP - 8));
                const x = cx + (j === 0 ? -BAR - PAIR_GAP / 2 : PAIR_GAP / 2);
                return (
                  <g key={s.key}>
                    <rect x={x} y={BASE - h} width={BAR} height={h} rx={5} fill={s.color} />
                    <rect x={x} y={BASE - h} width={BAR} height={h} rx={5} fill={`url(#${hatch})`} />
                    <text
                      x={x + BAR / 2}
                      y={BASE - h - 4}
                      textAnchor="middle"
                      className="fill-ink text-[10px] font-semibold tabular-nums"
                    >
                      {value}
                    </text>
                  </g>
                );
              })}
              <text
                x={cx}
                y={H - 3}
                textAnchor="middle"
                className={`text-[10px] ${week.current ? "fill-ink font-semibold" : "fill-muted"}`}
              >
                {week.current ? "This week" : formatSimDate(week.weekStart)}
              </text>
            </g>
          );
        })}
      </svg>
    </Card>
  );
}
