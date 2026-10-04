"use client";

import { X } from "lucide-react";
import { useDepot } from "@/store/provider";

/**
 * A frosted-glass panel over ~85% of the screen, with the scene blurred behind it (PRD §5.1).
 * Esc (handled by the Sidebar, which owns the panels) or a click on the blurred scene closes it.
 */
export function Sheet({ label, children }: { label: string; children: React.ReactNode }) {
  const closePanel = useDepot((s) => s.closePanel);
  return (
    <>
      <div aria-hidden className="absolute inset-0 z-20 bg-canvas/20 backdrop-blur-[6px]" onClick={closePanel} />
      <section
        role="dialog"
        aria-label={label}
        className="absolute top-24 right-4 bottom-4 left-[84px] z-20 flex flex-col overflow-hidden rounded-3xl border border-white/70 bg-white/60 shadow-card backdrop-blur-xl"
      >
        {children}
      </section>
    </>
  );
}

export function CloseButton() {
  const closePanel = useDepot((s) => s.closePanel);
  return (
    <button
      type="button"
      onClick={closePanel}
      aria-label="Close panel"
      className="rounded-xl p-2 text-muted hover:bg-canvas hover:text-ink"
    >
      <X size={18} />
    </button>
  );
}
