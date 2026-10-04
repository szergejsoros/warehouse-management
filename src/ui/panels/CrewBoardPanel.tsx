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
import { Crown, Inbox, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { crewBoard, dayOpen, type BoardJob } from "@/domain/scheduling";
import { dayStartOf } from "@/domain/time";
import type { CrewId, CrewMember, SimTime, TruckId } from "@/domain/types";
import { useDepot } from "@/store/provider";
import { formatNumber, formatSimDay, formatSimTime, plural } from "../format";
import { CloseButton, Sheet } from "../primitives/Sheet";
import { STAGE_COLOR } from "../primitives/StatusPill";

/** Drop target ids: a crew's day, or the tray of unscheduled jobs. */
const TRAY = "tray";
const cellId = (crewId: CrewId, day: SimTime) => `cell:${crewId}:${day}`;

/** The Crews panel (PRD §6.1): a weekly board of crews × Mon–Sat, with the unscheduled jobs in a side tray. */
export function CrewBoardPanel() {
  const open = useDepot((s) => s.ui.panel === "crews");
  if (!open) return null;
  return (
    <Sheet label="Crew board">
      <CrewBoard />
    </Sheet>
  );
}

function CrewBoard() {
  const depot = useDepot((s) => s.depot);
  const schedule = useDepot((s) => s.scheduleCollection);
  const unschedule = useDepot((s) => s.unscheduleCollection);
  const board = useMemo(() => crewBoard(depot), [depot]);
  const [dragging, setDragging] = useState<BoardJob | null>(null);
  // A short travel before a drag starts, so clicks on a card's truck picker still work.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const scheduledCount = board.rows.reduce((n, r) => n + r.cells.reduce((m, c) => m + c.length, 0), 0);
  const byRef = new Map(
    [...board.tray, ...board.rows.flatMap((r) => r.cells.flat())].map((b) => [b.job.ref, b] as const),
  );

  const onDragStart = ({ active }: DragStartEvent) => setDragging(byRef.get(String(active.id)) ?? null);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;
    const ref = String(active.id);
    if (over.id === TRAY) {
      unschedule(ref);
      return;
    }
    const { crewId, day } = over.data.current as { crewId: CrewId; day: SimTime };
    schedule(ref, crewId, day);
  };

  return (
    <>
      <header className="flex items-center gap-3 px-6 pt-5 pb-4">
        <h2 className="text-xl font-bold">Crew board</h2>
        <span className="text-sm text-muted">
          Week of {formatSimDay(board.days[0])} · {plural(scheduledCount, "collection")}
        </span>
        {board.conflicts.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-crit/10 px-2.5 py-1 text-xs font-semibold text-crit">
            <TriangleAlert size={13} /> {plural(board.conflicts.length, "conflict")}
          </span>
        )}
        <span className="ml-auto text-xs text-muted">Drag a job onto a crew's day to schedule it</span>
        <CloseButton />
      </header>
      {/* Drop where the pointer is: the drag preview is wider than a day cell, so rect overlap would pick a neighbour. */}
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="flex min-h-0 flex-1 gap-4 px-4 pb-4">
          <div className="min-w-0 flex-1 overflow-auto rounded-2xl">
            <table className="w-full table-fixed border-separate border-spacing-1 text-[13px]">
              <colgroup>
                <col className="w-48" />
                {board.days.map((day) => (
                  <col key={day} />
                ))}
              </colgroup>
              <thead className="sticky top-0 z-10">
                <tr>
                  <th scope="col" className="rounded-xl bg-white/90 px-3 py-2 text-left text-[11px] font-semibold text-muted">
                    Crew
                  </th>
                  {board.days.map((day) => (
                    <th
                      key={day}
                      scope="col"
                      className={`rounded-xl px-2 py-2 text-left text-xs font-semibold ${
                        day === dayStartOf(depot.simTime) ? "bg-accent text-white" : "bg-white/90"
                      }`}
                    >
                      {formatSimDay(day)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {board.rows.map(({ crew, missing, cells }) => (
                  <tr key={crew.id}>
                    <th scope="row" className="rounded-xl bg-white/80 px-3 py-2.5 text-left align-top font-normal">
                      <div className="flex items-center gap-2">
                        <span className="flex size-6 items-center justify-center rounded-lg bg-accent-soft text-xs font-bold text-accent">
                          {crew.id}
                        </span>
                        <span className="text-sm font-semibold">Crew {crew.id}</span>
                      </div>
                      <ul className="mt-1.5 flex flex-col gap-0.5">
                        {crew.members.map((m) => (
                          <Member key={m.name} member={m} />
                        ))}
                      </ul>
                      {missing.length > 0 && (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-crit">
                          <TriangleAlert size={12} /> No {missing.join(" or ")}
                        </span>
                      )}
                    </th>
                    {cells.map((jobs, i) => (
                      <DayCell key={board.days[i]} crewId={crew.id} day={board.days[i]}>
                        {jobs.map((b) => (
                          <ScheduledCard key={b.job.ref} item={b} />
                        ))}
                      </DayCell>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Tray items={board.tray} />
        </div>
        <DragOverlay dropAnimation={null}>{dragging && <DragPreview item={dragging} />}</DragOverlay>
      </DndContext>
    </>
  );
}

function Member({ member }: { member: CrewMember }) {
  return (
    <li className="flex items-center gap-1 text-[11px] leading-tight">
      {member.lead ? <Crown size={11} className="text-warn" aria-label="Crew lead" /> : <span className="w-[11px]" />}
      <span className={member.lead ? "font-semibold" : ""}>{member.name}</span>
      <span className="text-muted">· {member.role}</span>
    </li>
  );
}

/** A crew's day; it takes drops until the last start time for a collection. */
function DayCell({ crewId, day, children }: { crewId: CrewId; day: SimTime; children: React.ReactNode }) {
  const closed = useDepot((s) => !dayOpen(s.depot, day));
  const { setNodeRef, isOver } = useDroppable({ id: cellId(crewId, day), data: { crewId, day }, disabled: closed });
  return (
    <td
      ref={setNodeRef}
      className={`h-24 rounded-xl p-1 align-top transition-colors ${
        closed ? "bg-canvas/50" : isOver ? "bg-accent-soft outline-2 outline-accent outline-dashed" : "bg-white/50"
      }`}
    >
      <div className="flex flex-col gap-1">{children}</div>
    </td>
  );
}

/** Makes a job card draggable when it can still be (re)scheduled. */
function useJobDrag(item: BoardJob) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: item.job.ref, disabled: !item.movable });
  return {
    ref: setNodeRef,
    props: item.movable ? { ...attributes, ...listeners } : {},
    className: `${isDragging ? "opacity-30" : ""} ${item.movable ? "cursor-grab touch-none active:cursor-grabbing" : ""}`,
  };
}

/** A collection on the board: when, which truck, and any conflict. */
function ScheduledCard({ item }: { item: BoardJob }) {
  const drag = useJobDrag(item);
  const { job, conflicts, movable } = item;
  const booking = job.collection!;
  return (
    <div
      ref={drag.ref}
      {...drag.props}
      aria-label={`${job.ref}, ${job.customer}`}
      className={`rounded-lg border bg-white px-2 py-1.5 shadow-[0_1px_2px_rgba(35,37,58,0.06)] ${drag.className} ${
        conflicts.length > 0 ? "border-crit/60 ring-1 ring-crit/30" : "border-line"
      } ${movable ? "" : "opacity-70"}`}
    >
      <div className="flex items-center gap-1.5">
        <span className="size-1.5 shrink-0 rounded-full" style={{ background: STAGE_COLOR[job.status] }} />
        <span className="truncate text-xs font-semibold">{job.customer}</span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-muted tabular-nums">
        <span>
          {formatSimTime(booking.start)}–{formatSimTime(booking.end)}
        </span>
        <span>{formatNumber(job.surveyM3)} m³</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-1">
        <span className="truncate text-[11px] text-muted">{job.collectionAddress.suburb}</span>
        <TruckPicker jobRef={job.ref} truckId={booking.truckId} disabled={!movable} />
      </div>
      {conflicts.map((message) => (
        <p key={message} className="mt-1 flex items-start gap-1 text-[11px] leading-tight font-semibold text-crit">
          <TriangleAlert size={11} className="mt-px shrink-0" /> {message}
        </p>
      ))}
    </div>
  );
}

function TruckPicker({ jobRef, truckId, disabled }: { jobRef: string; truckId: TruckId; disabled: boolean }) {
  const trucks = useDepot((s) => s.depot.trucks);
  const assignTruck = useDepot((s) => s.assignTruck);
  return (
    <select
      aria-label={`Truck for ${jobRef}`}
      value={truckId}
      disabled={disabled}
      // Keep the pointer from starting a drag of the card.
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => assignTruck(jobRef, e.target.value as TruckId)}
      className="shrink-0 rounded-md border border-line bg-canvas/60 px-1 py-0.5 text-[11px] font-semibold disabled:opacity-60"
    >
      {trucks.map((t) => (
        <option key={t.id} value={t.id}>
          {t.id} · {t.capacityM3} m³
        </option>
      ))}
    </select>
  );
}

/** Booked jobs waiting for a crew; dropping a scheduled job here unschedules it. */
function Tray({ items }: { items: BoardJob[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: TRAY });
  return (
    <aside
      ref={setNodeRef}
      aria-label="Unscheduled jobs"
      className={`flex w-60 shrink-0 flex-col rounded-2xl border p-3 transition-colors ${
        isOver ? "border-accent border-dashed bg-accent-soft" : "border-line/70 bg-white/80"
      }`}
    >
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <Inbox size={15} /> Unscheduled
        <span className="ml-auto text-xs font-medium text-muted">{items.length} booked</span>
      </h3>
      <div className="mt-3 flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto">
        {items.length === 0 && <p className="py-6 text-center text-xs text-muted">Every booked job is scheduled.</p>}
        {items.map((item) => (
          <TrayCard key={item.job.ref} item={item} />
        ))}
      </div>
    </aside>
  );
}

function TrayCard({ item }: { item: BoardJob }) {
  const drag = useJobDrag(item);
  return (
    <div ref={drag.ref} {...drag.props} className={`rounded-xl border border-line bg-white px-3 py-2 ${drag.className}`}>
      <JobSummary item={item} />
    </div>
  );
}

function JobSummary({ item: { job } }: { item: BoardJob }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold">{job.ref}</span>
        <span className="text-[11px] font-semibold tabular-nums">{formatNumber(job.surveyM3)} m³</span>
      </div>
      <div className="truncate text-[13px] font-medium">{job.customer}</div>
      <div className="truncate text-[11px] text-muted">
        {job.collectionAddress.suburb}, {job.collectionAddress.postcode} · {plural(job.vaultCount, "vault")}
      </div>
    </>
  );
}

function DragPreview({ item }: { item: BoardJob }) {
  return (
    <div className="w-52 cursor-grabbing rounded-xl border border-accent bg-white px-3 py-2 shadow-card">
      <JobSummary item={item} />
    </div>
  );
}
