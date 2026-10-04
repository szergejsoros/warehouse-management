"use client";

import {
  Bell,
  CalendarClock,
  ClipboardList,
  Container,
  Package,
  Search,
  Timer,
  Truck,
  User,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { deriveKpis } from "@/domain/kpis";
import { searchDepot, type SearchResult } from "@/domain/search";
import { useDepot } from "@/store/provider";
import { AlertList, useAlerts } from "./cards/AlertsCard";
import { Card } from "./primitives/Card";
import { formatCountdown } from "./format";
import { HatchProgress } from "./primitives/HatchProgress";
import { SimClock } from "./SimClock";
import { useEscape } from "./useEscape";

export function TopBar() {
  const depot = useDepot((s) => s.depot);
  const kpis = useMemo(() => deriveKpis(depot), [depot]);
  const next = kpis.nextSailing;

  return (
    // Above the panel backdrop, so search and the clock stay usable while a panel is open.
    <header className="absolute inset-x-4 top-4 z-30 flex h-14 items-stretch gap-1.5">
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
      <AlertsBell />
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

const RESULT_ICON: Record<SearchResult["kind"], LucideIcon> = {
  customer: User,
  job: ClipboardList,
  vault: Package,
  container: Container,
};

/** Finds jobs, customers, vaults and containers; picking one flies the camera to it (PRD §5). */
function SearchBox() {
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const depot = useDepot((s) => s.depot);
  const goTo = useDepot((s) => s.goTo);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const results = useMemo(() => searchDepot(depot, query), [depot, query]);
  const showResults = open && query.trim() !== "";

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

  const pick = (result: SearchResult) => {
    goTo(result.target);
    setQuery("");
    input.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (results.length ? (i + step + results.length) % results.length : 0));
    } else if (e.key === "Enter" && results[active]) {
      pick(results[active]);
    } else if (e.key === "Escape") {
      // Leave search only; don't let the same Esc close a panel or card behind it.
      e.stopPropagation();
      setQuery("");
      input.current?.blur();
    }
  };

  return (
    <Card skeleton={false} className="relative flex min-w-24 flex-1 items-center gap-2 px-3.5 focus-within:ring-2 focus-within:ring-accent/40">
      <Search size={17} className="shrink-0 text-muted" />
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={showResults}
        aria-controls={listId}
        aria-activedescendant={showResults && results[active] ? `${listId}-${active}` : undefined}
        aria-label="Search jobs, customers, vaults and containers"
        placeholder="Search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
      />
      <kbd className="hidden rounded-md border border-line px-1.5 text-[11px] text-muted 2xl:inline">/</kbd>
      {showResults && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="absolute inset-x-0 top-full mt-2 min-w-80 overflow-hidden rounded-2xl border border-white/70 bg-white/95 p-1.5 shadow-card backdrop-blur-md"
        >
          {results.length === 0 && <li className="px-3 py-2 text-sm text-muted">No matches</li>}
          {results.map((result, i) => {
            const Icon = RESULT_ICON[result.kind];
            return (
              <li
                key={`${result.kind}:${result.title}:${result.subtitle}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // Keep focus in the input, so the blur doesn't close the list before the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(result)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] ${
                  i === active ? "bg-accent-soft" : ""
                }`}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-canvas/80 text-ink">
                  <Icon size={15} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="truncate font-semibold">{result.title}</span>
                  <span className="truncate text-[11px] text-muted">{result.subtitle}</span>
                </span>
                <span className="text-[11px] text-muted capitalize">{result.kind}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** The bell: how many alerts are active, and a dropdown of them (PRD §6.5). */
function AlertsBell() {
  const count = useAlerts().length;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEscape(open, close);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return (
    <div ref={root} className="relative shrink-0">
      <Card className="flex h-full w-12 items-center justify-center">
        <button
          type="button"
          aria-label={`Alerts: ${count} active`}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="relative rounded-lg p-2 text-ink hover:bg-canvas/70"
        >
          <Bell size={18} />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-crit px-1 text-[10px] leading-none font-bold text-white tabular-nums">
              {count}
            </span>
          )}
        </button>
      </Card>
      {open && (
        <div className="absolute top-full right-0 mt-2 w-80 rounded-2xl border border-white/70 bg-white/95 p-3 shadow-card backdrop-blur-md">
          <h2 className="mb-2 px-1 text-[15px] font-semibold">Alerts</h2>
          <AlertList onPick={close} />
        </div>
      )}
    </div>
  );
}

function Profile() {
  const site = useDepot((s) => s.depot.site);
  return (
    <Card skeleton={false} className="flex shrink-0 items-center gap-2.5 px-2 2xl:pr-4" title={`Ops Manager · ${site.code} ${site.name}`}>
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
