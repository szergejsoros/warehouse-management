export type Tone = "accent" | "ok" | "warn" | "crit" | "transit";

const FILL: Record<Tone, string> = {
  accent: "from-[#a9a8fa] to-accent",
  ok: "from-[#c3e88a] to-ok",
  warn: "from-[#fbc08f] to-warn",
  crit: "from-[#f6a0a0] to-crit",
  transit: "from-[#b5e1f8] to-transit",
};

const MARKER: Record<Tone, string> = {
  accent: "bg-[#4f4cd8]",
  ok: "bg-[#6fa81c]",
  warn: "bg-[#dd6c1c]",
  crit: "bg-[#cf2f2f]",
  transit: "bg-[#3aa6dd]",
};

/**
 * Progress bar in the reference style: a diagonal-hatched track, a soft gradient
 * fill, and a darker tick marking where the fill ends.
 */
export function HatchProgress({
  value,
  tone = "accent",
  size = "md",
  label,
}: {
  /** 0–1; clamped. */
  value: number;
  tone?: Tone;
  size?: "sm" | "md";
  label: string;
}) {
  const pct = Math.min(1, Math.max(0, value)) * 100;
  const height = size === "sm" ? "h-1.5" : "h-2.5";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={`relative ${height} w-full rounded-full bg-[#f3f3f8] bg-[repeating-linear-gradient(135deg,#dcdde9_0_1.5px,transparent_1.5px_5px)]`}
    >
      <div className={`h-full rounded-full bg-gradient-to-r ${FILL[tone]}`} style={{ width: `${pct}%` }} />
      <div
        className={`absolute -top-[3px] -bottom-[3px] w-[3px] -translate-x-1/2 rounded-full ${MARKER[tone]}`}
        style={{ left: `${pct}%` }}
      />
    </div>
  );
}
