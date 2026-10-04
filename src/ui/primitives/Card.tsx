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
