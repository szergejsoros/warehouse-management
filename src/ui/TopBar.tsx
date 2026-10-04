"use client";

import { Bell, CalendarClock, Container, Search, Timer, Truck, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { deriveKpis } from "@/domain/kpis";
import { useDepot } from "@/store/provider";
import { Card } from "./primitives/Card";
import { formatCountdown } from "./format";
import { HatchProgress } from "./primitives/HatchProgress";
import { SimClock } from "./SimClock";

export function TopBar() {
  const depot = useDepot((s) => s.depot);
  const kpis = useMemo(() => deriveKpis(depot), [depot]);
  const next = kpis.nextSailing;

  return (
    <header className="absolute inset-x-4 top-4 z-10 flex h-14 items-stretch gap-1.5">
      <Logo />
      <KpiChip icon={Container} label="Vaults in store">
        {kpis.vaultsInStore}
        <span className="font-medium text-muted">/{kpis.vaultCapacity}</span>
      </KpiChip>
      <KpiChip icon={Truck} label="Collections this week">
        {kpis.collectionsThisWeek}
      </KpiChip>
      <KpiChip icon={CalendarClock} label="Next sailing fill">
        {next ? (
          <span className="flex items-center gap-2.5">
            {Math.round(next.fillPct)}%
            <span className="w-16">
              <HatchProgress value={next.fillPct / 100} size="sm" label={`${next.containerId} fill`} />
            </span>
          </span>
        ) : (
          "—"
        )}
      </KpiChip>
      <KpiChip icon={Timer} label="Cut-off in">
        {next ? formatCountdown(next.cutoffInMs) : "—"}
      </KpiChip>
      <SearchBox />
      <Card className="flex w-12 shrink-0 items-center justify-center">
        <button type="button" aria-label="Notifications" className="rounded-lg p-2 text-ink hover:bg-canvas/70">
          <Bell size={18} />
        </button>
      </Card>
      <Profile />
      <SimClock />
    </header>
  );
}

function Logo() {
  return (
    <div className="flex shrink-0 items-center gap-2.5 rounded-2xl bg-accent pr-4 pl-2.5 text-white shadow-card">
      <span className="flex size-8 items-center justify-center rounded-lg bg-white text-sm font-extrabold text-accent">
        G
      </span>
      <span className="text-[17px] font-bold tracking-tight">GRX Relo</span>
    </div>
  );
}

function KpiChip({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex shrink-0 items-center gap-2 px-2.5">
      <span className="hidden size-7 items-center justify-center rounded-lg bg-canvas/80 text-ink 2xl:flex">
        <Icon size={16} />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[11px] whitespace-nowrap text-muted">{label}</span>
        <span className="text-[15px] font-bold tabular-nums">{children}</span>
      </span>
    </Card>
  );
}

function SearchBox() {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focusOnSlash = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable]");
      if (e.key === "/" && !typing) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", focusOnSlash);
    return () => window.removeEventListener("keydown", focusOnSlash);
  }, []);

  return (
    <Card className="flex min-w-24 flex-1 items-center gap-2 px-3.5 focus-within:ring-2 focus-within:ring-accent/40">
      <Search size={17} className="shrink-0 text-muted" />
      <input
        ref={input}
        type="search"
        aria-label="Search jobs, customers, vaults and containers"
        placeholder="Search"
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
      />
      <kbd className="hidden rounded-md border border-line px-1.5 text-[11px] text-muted 2xl:inline">/</kbd>
    </Card>
  );
}

function Profile() {
  const site = useDepot((s) => s.depot.site);
  return (
    <Card className="flex shrink-0 items-center gap-2.5 px-2 2xl:pr-4" title={`Ops Manager · ${site.code} ${site.name}`}>
      <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">
        OM
      </span>
      {/* Below 2xl only the avatar shows, to leave room for the sim clock controls. */}
      <span className="hidden flex-col leading-tight 2xl:flex">
        <span className="text-[11px] whitespace-nowrap text-muted">
          {site.code} {site.name}
        </span>
        <span className="text-sm font-semibold whitespace-nowrap">Ops Manager</span>
      </span>
    </Card>
  );
}
