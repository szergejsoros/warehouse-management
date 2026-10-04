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
import type { Panel, Preset } from "@/store/depot-store";
import { useDepot } from "@/store/provider";
import { Card } from "./primitives/Card";
import { useEscape } from "./useEscape";

const CAMERA_PRESETS: { id: Preset; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "warehouse", label: "Warehouse", icon: Warehouse },
  { id: "yard", label: "Yard / Fleet", icon: Truck },
  { id: "load-planner", label: "Load Planner", icon: Boxes },
  { id: "sea", label: "Sea tracking", icon: Ship },
];

/** These open full panels over the scene rather than moving the camera (PRD §5.1). */
const PANELS: { id: Panel; label: string; icon: LucideIcon }[] = [
  { id: "crews", label: "Crews", icon: Users },
  { id: "jobs", label: "Jobs", icon: ClipboardList },
];

export function Sidebar() {
  const panelOpen = useDepot((s) => s.ui.panel !== null);
  const closePanel = useDepot((s) => s.closePanel);
  // Esc closes whichever panel is open (PRD §5.1).
  useEscape(panelOpen, closePanel);
  return (
    // Above the panel backdrop, so the views stay reachable while a panel is open.
    <nav aria-label="Views" className="absolute top-24 left-4 z-30">
      <Card skeleton={false} className="flex flex-col items-center gap-1.5 p-1.5">
        {CAMERA_PRESETS.map((item) => (
          <PresetItem key={item.id} {...item} />
        ))}
        <span className="my-1 h-px w-6 bg-line" />
        {PANELS.map((item) => (
          <PanelItem key={item.id} {...item} />
        ))}
      </Card>
    </nav>
  );
}

/** A camera preset; it shows as current only while no panel covers the view. */
function PresetItem({ id, ...item }: { id: Preset; label: string; icon: LucideIcon }) {
  const active = useDepot((s) => s.ui.activePreset === id && s.ui.panel === null);
  const setPreset = useDepot((s) => s.setPreset);
  return <SidebarItem {...item} active={active} onClick={() => setPreset(id)} />;
}

/** Opens its panel, or closes it if it is already open. */
function PanelItem({ id, ...item }: { id: Panel; label: string; icon: LucideIcon }) {
  const active = useDepot((s) => s.ui.panel === id);
  const openPanel = useDepot((s) => s.openPanel);
  const closePanel = useDepot((s) => s.closePanel);
  return <SidebarItem {...item} active={active} onClick={() => (active ? closePanel() : openPanel(id))} />;
}

function SidebarItem({
  label,
  icon: Icon,
  active,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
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
