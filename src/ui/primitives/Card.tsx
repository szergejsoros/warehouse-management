import type { HTMLAttributes } from "react";

/** Frosted white floating surface that sits over the 3D scene. */
export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-2xl border border-white/70 bg-white/80 shadow-card backdrop-blur-md ${className}`}
      {...props}
    />
  );
}

/** A floating card's heading, with optional muted detail on the right. */
export function CardTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-[15px] font-semibold whitespace-nowrap">{children}</h2>
      {aside && <span className="truncate text-[11px] text-muted">{aside}</span>}
    </div>
  );
}

/** A white inset row inside a card, as in the reference "Sector" rows. */
export function CardRow({ swatch, label, value }: { swatch: string; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-line/70 bg-white/80 px-3 py-2 text-[13px]">
      <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: swatch }} />
      <span className="flex-1 font-medium">{label}</span>
      <span className="text-xs whitespace-nowrap text-muted tabular-nums">{value}</span>
    </div>
  );
}
