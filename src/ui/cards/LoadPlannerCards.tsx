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
/** A container's tile or contents list; the ready list has no container. */
type DropData = { containerId?: string };

interface BayContainer {
  container: Container;
  sailing: Sailing;
  fill: FillStats;
  colour: string;
}

/** The floating cards of the Load Planner preset (PRD §6.3): the container bay and the load planner, sharing one drag. */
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
        .slice(0, CONTAINER_COLOUR.length)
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
      <div className="absolute top-24 right-[68px] z-10">
        <ContainerBayCard bay={bay} selectedId={selected?.container.id} />
      </div>
      {selected && (
        <div className="absolute bottom-4 left-[84px] z-10">
          <PlannerCard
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

/** The two containers in the bay: sailing, cut-off, fill and limits. Click one to plan it, or drop a job on it. */
function ContainerBayCard({ bay, selectedId }: { bay: BayContainer[]; selectedId?: string }) {
  return (
    <Card className="w-80 p-4">
      <CardTitle aside="London Gateway → Sydney">Container bay</CardTitle>
      <ul className="mt-3 flex flex-col gap-2">
        {bay.map((b) => (
          <ContainerTile key={b.container.id} item={b} selected={b.container.id === selectedId} />
        ))}
      </ul>
      <p className="mt-3 flex items-center gap-2 text-[11px] text-muted">
        <span
          className="size-2.5 rounded-[3px] border"
          style={{ background: `${TINT_COLOUR.allocated}73`, borderColor: TINT_COLOUR.allocated }}
        />
        Allocated vaults glow in the racks and show inside as planned positions until loaded.
      </p>
    </Card>
  );
}

function ContainerTile({ item, selected }: { item: BayContainer; selected: boolean }) {
  const simTime = useDepot((s) => s.depot.simTime);
  const select = useDepot((s) => s.selectPlannerContainer);
  const { container, sailing, fill, colour } = item;
  const open = container.status === "open";
  const { setNodeRef, isOver } = useDroppable({
    id: `tile:${container.id}`,
    data: { containerId: container.id } satisfies DropData,
    disabled: !open || container.cutoffMissed,
  });
  const overweight = isOverweight(container, fill);

  return (
    <li ref={setNodeRef}>
      <button
        type="button"
        onClick={() => select(container.id)}
        aria-pressed={selected}
        className={`w-full rounded-xl border bg-white/80 px-3 py-2.5 text-left text-[13px] transition-colors ${
          isOver ? "border-accent bg-accent-soft" : selected ? "border-accent/60 ring-2 ring-accent/25" : "border-line/70 hover:border-accent/40"
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colour }} />
          <span className="flex-1 font-semibold">{container.id}</span>
          <span className="text-sm font-bold tabular-nums">{Math.round(fill.fillPct)}%</span>
        </div>
        <p className="mt-0.5 text-[11px] text-muted">
          {sailing.vessel} · sails {formatSimDay(sailing.sailsAt)} ·{" "}
          {!open ? (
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
            {fill.positionsUsed}/{container.positions} positions
          </span>
          <span className={overweight ? "font-semibold text-crit" : ""}>
            {formatNumber(fill.grossKg)} / {formatNumber(container.maxPayloadKg)} kg
          </span>
        </div>
      </button>
    </li>
  );
}

/** Ready jobs in store beside the selected container's contents; drag between them, or onto the other container. */
function PlannerCard({
  selected,
  ready,
  contents,
  sort,
  onSort,
  refused,
}: {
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
  const { container, fill } = selected;
  const open = container.status === "open";
  const plannable = open && !container.cutoffMissed;
  const blocker = forkliftBusy ? "the forklift is busy" : sealBlocker(depot, container.id);

  return (
    <Card className="flex w-[640px] flex-col p-4">
      <CardTitle aside={refused ?? "Drag jobs between the lists, or onto the other container"}>Load Planner</CardTitle>
      <div className="mt-3 grid h-[340px] grid-cols-2 gap-3">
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
        />
        <JobList
          id={`contents:${container.id}`}
          containerId={plannable ? container.id : undefined}
          title={`${container.id} contents`}
          aside={
            <span className="text-[11px] text-muted tabular-nums">
              {formatNumber(fill.cargoM3)} m³ · {fill.positionsUsed}/{container.positions}
            </span>
          }
          jobs={contents}
          empty="Nothing allocated yet. Drag jobs here or suggest a load."
          movable={plannable}
        />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-[11px] text-muted">
          {blocker && open ? `Can't seal: ${blocker}.` : "Oldest in storage first, within m³, positions and payload."}
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            disabled={!plannable}
            onClick={() => suggestLoad(container.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-accent/40 bg-white px-3.5 py-2 text-[13px] font-semibold text-accent shadow-sm hover:bg-accent-soft disabled:opacity-40"
          >
            <Sparkles size={14} /> Suggest load
          </button>
          <button
            type="button"
            disabled={blocker !== null}
            title={blocker ? `Can't seal: ${blocker}` : `Load ${container.id} and seal it`}
            onClick={() => loadAndSeal(container.id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-accent/90 disabled:opacity-40"
          >
            <PackageCheck size={14} /> Load &amp; seal
          </button>
        </div>
      </div>
    </Card>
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
}: {
  id: string;
  /** The container a job dropped here is allocated to; none for the ready list. */
  containerId?: string;
  title: string;
  aside: React.ReactNode;
  jobs: JobLoad[];
  empty: string;
  movable?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, data: { containerId } satisfies DropData, disabled: !movable });
  return (
    <section
      ref={setNodeRef}
      aria-label={title}
      className={`flex min-h-0 flex-col rounded-xl border p-2 transition-colors ${
        isOver ? "border-accent bg-accent-soft/70" : "border-line/70 bg-white/50"
      }`}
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
      className={`rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] ${overlay ? "w-[290px] shadow-card" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold">{load.customer}</span>
        <span className="shrink-0 font-semibold tabular-nums">{formatNumber(load.cargoM3)} m³</span>
      </div>
      <div className="mt-0.5 flex justify-between gap-2 text-[11px] text-muted tabular-nums">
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
