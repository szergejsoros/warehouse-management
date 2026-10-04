"use client";

import {
  Boxes,
  ClipboardList,
  LayoutDashboard,
  Ship,
  Truck,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { Preset } from "@/store/depot-store";
import { useDepot } from "@/store/provider";
import { Card } from "./primitives/Card";

const CAMERA_PRESETS: { id: Preset; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "warehouse", label: "Warehouse", icon: Warehouse },
  { id: "yard", label: "Yard / Fleet", icon: Truck },
  { id: "load-planner", label: "Load Planner", icon: Boxes },
  { id: "sea", label: "Sea tracking", icon: Ship },
];

/** These open full panels over the scene rather than moving the camera (PRD §5.1). */
const PANELS: { id: Preset; label: string; icon: LucideIcon }[] = [
  { id: "crews", label: "Crews", icon: Users },
  { id: "jobs", label: "Jobs", icon: ClipboardList },
];

export function Sidebar() {
  return (
    <nav aria-label="Views" className="absolute top-24 left-4 z-10">
      <Card className="flex flex-col items-center gap-1.5 p-1.5">
        {CAMERA_PRESETS.map((item) => (
          <SidebarItem key={item.id} {...item} />
        ))}
        <span className="my-1 h-px w-6 bg-line" />
        {PANELS.map((item) => (
          <SidebarItem key={item.id} {...item} />
        ))}
      </Card>
    </nav>
  );
}

function SidebarItem({ id, label, icon: Icon }: { id: Preset; label: string; icon: LucideIcon }) {
  const active = useDepot((s) => s.ui.activePreset === id);
  const setPreset = useDepot((s) => s.setPreset);
  return (
    <button
      type="button"
      onClick={() => setPreset(id)}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`group relative flex size-11 items-center justify-center rounded-xl transition-colors ${
        active ? "bg-accent text-white shadow-[0_6px_16px_-6px_var(--color-accent)]" : "text-ink hover:bg-canvas/80"
      }`}
    >
      <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
      <span className="pointer-events-none absolute left-full ml-3 rounded-lg bg-ink px-2 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </button>
  );
}
