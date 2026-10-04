"use client";

import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { PackageCheck, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import {
  containerJobs,
  fillStats,
  isOverweight,
  readyJobs,
  sealBlocker,
  type FillStats,
  type JobLoad,
  type ReadySort,
} from "@/domain/consolidation";
import { upcomingContainers } from "@/domain/kpis";
import { BAY_SPOTS } from "@/domain/search";
import { CONTAINER_STATUS_LABEL, type Container, type Sailing } from "@/domain/types";
import { CONTAINER_COLOUR, TINT_COLOUR } from "@/scene/palette";
import { useDepot } from "@/store/provider";
import { formatCountdown, formatNumber, formatSimDay, plural } from "../format";
import { Card, CardTitle } from "../primitives/Card";
import { HatchProgress } from "../primitives/HatchProgress";

/** Drop target for jobs going back to the ready list. */
const READY = "ready";

/** What a dragged job and a drop target carry. */
type DragData = { load: JobLoad };
/** A container's tab or contents list; the ready list has no container. */
type DropData = { containerId?: string };

interface BayContainer {
  container: Container;
  sailing: Sailing;
  fill: FillStats;
  colour: string;
}

/** The floating card of the Load Planner preset (PRD §6.3). */
export function LoadPlannerCards() {
  const active = useDepot((s) => s.ui.activePreset === "load-planner");
  if (!active) return null;
  return <LoadPlanner />;
}

function LoadPlanner() {
  const depot = useDepot((s) => s.depot);
  const selectedId = useDepot((s) => s.ui.plannerContainerId);
  const allocateJob = useDepot((s) => s.allocateJob);
  const releaseJob = useDepot((s) => s.releaseJob);
  const [sort, setSort] = useState<ReadySort>("days");
  const [dragging, setDragging] = useState<JobLoad | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const bay = useMemo(
    (): BayContainer[] =>
      upcomingContainers(depot)
        .slice(0, BAY_SPOTS)
        .map((c, i) => ({ ...c, fill: fillStats(depot, c.container.id), colour: CONTAINER_COLOUR[i] })),
    [depot],
  );
  // After a sailing leaves, a picked container may no longer be in the bay.
  const selected = bay.find((b) => b.container.id === selectedId) ?? bay[0];
  const ready = useMemo(() => readyJobs(depot, sort), [depot, sort]);
  const contents = useMemo(() => (selected ? containerJobs(depot, selected.container.id) : []), [depot, selected]);

  const onDragStart = ({ active }: DragStartEvent) => {
    setRefused(null);
    setDragging((active.data.current as DragData).load);
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    setRefused(null);
    if (!over) return;
    const ref = String(active.id);
    const { containerId } = (over.data.current ?? {}) as DropData;
    if (over.id === READY) {
      if (contents.some((j) => j.ref === ref)) releaseJob(ref);
    } else if (containerId && !allocateJob(ref, containerId)) {
      setRefused(`${ref} doesn't fit in ${containerId}`);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      {selected && (
        <div className="absolute right-[68px] bottom-4 z-10">
          <PlannerCard
            bay={bay}
            selected={selected}
            ready={ready}
            contents={contents}
            sort={sort}
            onSort={setSort}
            refused={refused}
          />
        </div>
      )}
      <DragOverlay dropAnimation={null}>{dragging && <JobRow load={dragging} overlay />}</DragOverlay>
    </DndContext>
  );
}

/**
 * The Load Planner (PRD §6.3): a tab per container in the bay, and the picked
 * one's contents above the ready jobs in store. Drag between the lists, or onto
 * another container's tab.
 */
function PlannerCard({
  bay,
  selected,
  ready,
  contents,
  sort,
  onSort,
  refused,
}: {
  bay: BayContainer[];
  selected: BayContainer;
  ready: JobLoad[];
  contents: JobLoad[];
  sort: ReadySort;
  onSort: (sort: ReadySort) => void;
  refused: string | null;
}) {
  const suggestLoad = useDepot((s) => s.suggestLoad);
  const loadAndSeal = useDepot((s) => s.loadAndSeal);
  const forkliftBusy = useDepot((s) => s.ui.loading !== null);
  const depot = useDepot((s) => s.depot);
  const { container } = selected;
  const open = container.status === "open";
  const plannable = open && !container.cutoffMissed;
  const blocker = forkliftBusy ? "the forklift is busy" : sealBlocker(depot, container.id);

  return (
    <Card className="flex w-[294px] flex-col p-4">
      <CardTitle aside="→ Sydney">Load Planner</CardTitle>
      <div className="mt-3 flex gap-1 rounded-xl bg-canvas/70 p-1" role="tablist" aria-label="Containers in the bay">
        {bay.map((b) => (
          <ContainerTab key={b.container.id} item={b} selected={b.container.id === container.id} />
        ))}
      </div>
      <div className="mt-2">
        <ContainerSummary item={selected} />
      </div>
      <p className={`mt-2 truncate px-1 text-[11px] ${refused ? "font-semibold text-crit" : "text-muted"}`}>
        {refused ?? "Drag jobs between the lists, or onto a tab."}
      </p>
      <div className="mt-1.5 flex flex-col gap-2">
        <JobList
          id={`contents:${container.id}`}
          containerId={plannable ? container.id : undefined}
          title={`${container.id} contents`}
          jobs={contents}
          empty="Nothing allocated yet. Drag jobs here or suggest a load."
          movable={plannable}
          className="h-[136px]"
        />
        <JobList
          id={READY}
          title="Ready jobs in store"
          aside={
            <div className="flex gap-0.5 rounded-lg bg-canvas/70 p-0.5 text-[11px]" role="group" aria-label="Sort ready jobs">
              {(
                [
                  ["days", "Days"],
                  ["m3", "m³"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={sort === value}
                  onClick={() => onSort(value)}
                  className={`rounded-md px-2 py-0.5 font-medium ${sort === value ? "bg-white shadow-sm" : "text-muted"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
          jobs={ready}
          empty="No jobs waiting in store."
          className="h-[190px]"
        />
      </div>
      <p className="mt-2.5 flex items-center gap-2 text-[11px] text-muted">
        <span
          className="size-2.5 shrink-0 rounded-[3px] border"
          style={{ background: `${TINT_COLOUR.allocated}73`, borderColor: TINT_COLOUR.allocated }}
        />
        {blocker && open ? `Can't seal: ${blocker}.` : "Allocated vaults glow in the racks."}
      </p>
      <div className="mt-2.5 flex justify-end gap-2">
        <button
          type="button"
          disabled={!plannable}
          title="Oldest in storage first, within m³, positions and payload"
          onClick={() => suggestLoad(container.id)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-accent/40 bg-white px-2 py-2 text-[12px] whitespace-nowrap font-semibold text-accent shadow-sm hover:bg-accent-soft disabled:opacity-40"
        >
          <Sparkles size={14} /> Suggest load
        </button>
        <button
          type="button"
          disabled={blocker !== null}
          title={blocker ? `Can't seal: ${blocker}` : `Load ${container.id} and seal it`}
          onClick={() => loadAndSeal(container.id)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-2 py-2 text-[12px] whitespace-nowrap font-semibold text-white shadow-sm hover:bg-accent/90 disabled:opacity-40"
        >
          <PackageCheck size={14} /> Load &amp; seal
        </button>
      </div>
    </Card>
  );
}

/** One tab per container in the bay: click to plan it, or drop a job on it. */
function ContainerTab({ item, selected }: { item: BayContainer; selected: boolean }) {
  const select = useDepot((s) => s.selectPlannerContainer);
  const { container, fill, colour } = item;
  const { setNodeRef, isOver } = useDroppable({
    id: `tile:${container.id}`,
    data: { containerId: container.id } satisfies DropData,
    disabled: container.status !== "open" || container.cutoffMissed,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      role="tab"
      aria-selected={selected}
      aria-label={`${container.id}, ${Math.round(fill.fillPct)}% full`}
      onClick={() => select(container.id)}
      className={`flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-lg border px-1 py-1.5 text-left transition-colors ${
        isOver
          ? "border-accent bg-accent-soft"
          : selected
            ? "border-accent/60 bg-white shadow-sm ring-2 ring-accent/20"
            : "border-transparent bg-white/40 hover:border-accent/30 hover:bg-white/70"
      }`}
    >
      <span className="truncate text-[10px] font-semibold">
        <span className="font-normal text-muted">GRXU-</span>
        {container.id.replace("GRXU-", "")}
      </span>
      <span className="flex max-w-full items-center gap-1.5 text-[13px] font-bold tabular-nums">
        <span className="size-2 shrink-0 rounded-[2px]" style={{ background: colour }} />
        {container.status === "open" ? (
          `${Math.round(fill.fillPct)}%`
        ) : (
          <span className="truncate text-[11px]">{CONTAINER_STATUS_LABEL[container.status]}</span>
        )}
      </span>
    </button>
  );
}

/** The picked container at a glance: sailing, cut-off, fill and limits. */
function ContainerSummary({ item }: { item: BayContainer }) {
  const simTime = useDepot((s) => s.depot.simTime);
  const { container, sailing, fill } = item;
  const overweight = isOverweight(container, fill);
  return (
    <div className="rounded-xl border border-line/70 bg-white/80 px-3 py-2.5 text-[13px]">
      <p className="text-[11px] text-muted">
        {sailing.vessel} · sails {formatSimDay(sailing.sailsAt)} ·{" "}
        {container.status !== "open" ? (
          <span className="font-semibold text-ink">{CONTAINER_STATUS_LABEL[container.status]}</span>
        ) : container.cutoffMissed ? (
          <span className="font-semibold text-crit">missed cut-off</span>
        ) : (
          <>cut-off in {formatCountdown(sailing.cutoffAt - simTime)}</>
        )}
      </p>
      <div className="mt-2">
        <HatchProgress value={fill.fillPct / 100} size="sm" label={`${container.id} fill`} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted tabular-nums">
        <span>
          {fill.positionsUsed}/{container.positions} positions · {formatNumber(fill.cargoM3)} m³
        </span>
        <span className={overweight ? "font-semibold text-crit" : ""}>
          {formatNumber(fill.grossKg)} / {formatNumber(container.maxPayloadKg)} kg
        </span>
      </div>
    </div>
  );
}

function JobList({
  id,
  containerId,
  title,
  aside,
  jobs,
  empty,
  movable = true,
  className = "",
}: {
  id: string;
  /** The container a job dropped here is allocated to; none for the ready list. */
  containerId?: string;
  title: string;
  aside?: React.ReactNode;
  jobs: JobLoad[];
  empty: string;
  movable?: boolean;
  className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, data: { containerId } satisfies DropData, disabled: !movable });
  return (
    <section
      ref={setNodeRef}
      aria-label={title}
      className={`flex min-h-0 flex-col rounded-xl border p-2 transition-colors ${
        isOver ? "border-accent bg-accent-soft/70" : "border-line/70 bg-white/50"
      } ${className}`}
    >
      <header className="flex items-center justify-between gap-2 px-1 pb-2">
        <h3 className="text-[13px] font-semibold">
          {title} <span className="font-normal text-muted">· {jobs.length}</span>
        </h3>
        {aside}
      </header>
      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {jobs.length === 0 && <li className="px-1 py-2 text-xs text-muted">{empty}</li>}
        {jobs.map((load) => (
          <li key={load.ref}>
            <DraggableJob load={load} movable={movable} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DraggableJob({ load, movable }: { load: JobLoad; movable: boolean }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: load.ref,
    data: { load } satisfies DragData,
    disabled: !movable,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`${isDragging ? "opacity-30" : ""} ${movable ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
    >
      <JobRow load={load} />
    </div>
  );
}

/** A job as the planner lists it: who, how long in store, and what it takes up. */
function JobRow({ load, overlay = false }: { load: JobLoad; overlay?: boolean }) {
  return (
    <div
      aria-label={`${load.ref}, ${load.customer}`}
      className={`rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] ${overlay ? "w-[246px] shadow-card" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold">{load.customer}</span>
        <span className="shrink-0 font-semibold tabular-nums">{formatNumber(load.cargoM3)} m³</span>
      </div>
      <div className="mt-0.5 flex flex-wrap justify-between gap-x-2 text-[11px] text-muted tabular-nums">
        <span>
          {load.ref} · {plural(load.daysInStore, "day")} in store
        </span>
        <span>
          {plural(load.vaultCount, "vault")} · {formatNumber(load.grossKg)} kg
        </span>
      </div>
    </div>
  );
}
