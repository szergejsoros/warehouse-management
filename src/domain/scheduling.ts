import { DAY, dayStartOf, HOUR, WEEK, weekStartOf } from "./time";
import type { CollectionBooking, Crew, CrewId, DepotState, Job, SimTime, Truck, TruckId } from "./types";

/** What a crew needs to go out on a collection. */
export type MissingRole = "lead" | "driver";

/** A scheduling conflict on the crew board (PRD §6.1); `jobRefs` are the collections it affects. */
export type Conflict = { id: string; jobRefs: string[] } & (
  | { kind: "over-capacity"; truckId: TruckId; jobM3: number; capacityM3: number }
  | { kind: "truck-double-booked"; truckId: TruckId }
  | { kind: "crew-double-booked"; crewId: CrewId }
  | { kind: "crew-incomplete"; crewId: CrewId; missing: MissingRole[] }
);

type Booked = Job & { collection: CollectionBooking };

/** Collections booked and not yet over, earliest first; one past its end time no longer ties up its crew or truck. */
const upcoming = (state: DepotState): Booked[] =>
  state.jobs
    .filter(
      (j): j is Booked => j.status === "collection-scheduled" && j.collection !== null && j.collection.end > state.simTime,
    )
    .sort((a, b) => a.collection.start - b.collection.start);

type Window = Pick<CollectionBooking, "start" | "end">;

const overlap = (a: Window, b: Window) => a.start < b.end && b.start < a.end;

const truckById = (state: DepotState, id: TruckId): Truck => state.trucks.find((t) => t.id === id)!;

/** Every pair of overlapping collections that share `key`, as [earlier, later]. */
function clashes(booked: Booked[], key: (c: CollectionBooking) => string): [Booked, Booked][] {
  return booked.flatMap((a, i) =>
    booked
      .slice(i + 1)
      .filter((b) => key(a.collection) === key(b.collection) && overlap(a.collection, b.collection))
      .map((b): [Booked, Booked] => [a, b]),
  );
}

/** What a crew lacks to go out on a collection: a lead, a driver, or both. */
export const missingRoles = (crew: Crew): MissingRole[] => [
  ...(crew.members.some((m) => m.lead) ? [] : ["lead" as const]),
  ...(crew.members.some((m) => m.role === "driver") ? [] : ["driver" as const]),
];

/** Every scheduling conflict among the upcoming collections (PRD §6.1), earliest affected collection first. */
export function findConflicts(state: DepotState): Conflict[] {
  const booked = upcoming(state);
  const startOf = new Map(booked.map((j) => [j.ref, j.collection.start]));
  const conflicts: Conflict[] = [
    ...booked.flatMap((job): Conflict[] => {
      const truck = truckById(state, job.collection.truckId);
      if (job.surveyM3 <= truck.capacityM3) return [];
      return [
        {
          id: `over-capacity:${job.ref}`,
          kind: "over-capacity",
          truckId: truck.id,
          jobM3: job.surveyM3,
          capacityM3: truck.capacityM3,
          jobRefs: [job.ref],
        },
      ];
    }),
    ...clashes(booked, (c) => c.truckId).map(([a, b]): Conflict => ({
      id: `truck-double-booked:${a.ref}+${b.ref}`,
      kind: "truck-double-booked",
      truckId: a.collection.truckId,
      jobRefs: [a.ref, b.ref],
    })),
    ...clashes(booked, (c) => c.crewId).map(([a, b]): Conflict => ({
      id: `crew-double-booked:${a.ref}+${b.ref}`,
      kind: "crew-double-booked",
      crewId: a.collection.crewId,
      jobRefs: [a.ref, b.ref],
    })),
    ...state.crews.flatMap((crew): Conflict[] => {
      const jobRefs = booked.filter((j) => j.collection.crewId === crew.id).map((j) => j.ref);
      const missing = missingRoles(crew);
      if (jobRefs.length === 0 || missing.length === 0) return [];
      return [{ id: `crew-incomplete:${crew.id}`, kind: "crew-incomplete", crewId: crew.id, missing, jobRefs }];
    }),
  ];
  const earliest = (c: Conflict) => Math.min(...c.jobRefs.map((ref) => startOf.get(ref)!));
  return conflicts.sort((a, b) => earliest(a) - earliest(b));
}

/** One line saying what is wrong, for the board and the Alerts card. */
export function conflictMessage(state: DepotState, conflict: Conflict): string {
  switch (conflict.kind) {
    case "over-capacity":
      return `${conflict.jobM3} m³ won't fit ${truckById(state, conflict.truckId).reg} (${conflict.capacityM3} m³)`;
    case "truck-double-booked":
      return `${truckById(state, conflict.truckId).reg} double-booked`;
    case "crew-double-booked":
      return `Crew ${conflict.crewId} double-booked`;
    case "crew-incomplete":
      return `Crew ${conflict.crewId} has no ${conflict.missing.join(" or ")}`;
  }
}

/** Crews work Mon–Sat; the board shows the sim week's six working days. */
export const BOARD_DAYS = 6;
/** Collections start at 08:00 at the earliest ... */
const DAY_START_HOUR = 8;
/** ... and no later than 14:00, so the crew is back by evening. */
const LAST_START_HOUR = 14;

/** How long a collection takes: 3 h plus an hour per 8 m³ surveyed. */
const collectionHours = (surveyM3: number) => 3 + Math.ceil(surveyM3 / 8);

/** Whether a collection can still start on `day` (midnight): it takes drops until its last start time. */
export const dayOpen = (state: DepotState, day: SimTime) => state.simTime < day + LAST_START_HOUR * HOUR;

/**
 * When a job dropped on a crew's `day` (midnight) would be collected: from 08:00, the next
 * whole hour if that is already past, or once the crew is back from its earlier collections
 * that day; null if that is too late to start.
 */
function collectionWindow(state: DepotState, job: Job, crewId: CrewId, day: SimTime): Window | null {
  const nextHour = Math.ceil((state.simTime + 1) / HOUR) * HOUR;
  const crewBack = upcoming(state)
    .filter((j) => j.ref !== job.ref && j.collection.crewId === crewId && dayStartOf(j.collection.start) === day)
    .map((j) => j.collection.end);
  const start = Math.max(day + DAY_START_HOUR * HOUR, nextHour, ...crewBack);
  if (start > day + LAST_START_HOUR * HOUR) return null;
  return { start, end: start + collectionHours(job.surveyM3) * HOUR };
}

/** Whether a job can still be put on the board, moved or taken off it: booked, or scheduled and not started. */
export function canReschedule(state: DepotState, job: Job): boolean {
  if (job.status === "booked") return true;
  return job.status === "collection-scheduled" && job.collection !== null && job.collection.start > state.simTime;
}

/** Whether no other collection has the truck during the window. */
const truckFree = (state: DepotState, job: Job, truckId: TruckId, window: Window) =>
  !upcoming(state).some((o) => o.ref !== job.ref && o.collection.truckId === truckId && overlap(o.collection, window));

/** The smallest truck that fits the job and is free for the window; else the smallest that fits; else the biggest. */
function pickTruck(state: DepotState, job: Job, window: Window): TruckId {
  const bySize = [...state.trucks].sort((a, b) => a.capacityM3 - b.capacityM3);
  const fits = bySize.filter((t) => t.capacityM3 >= job.surveyM3);
  const free = fits.find((t) => truckFree(state, job, t.id, window));
  return (free ?? fits[0] ?? bySize[bySize.length - 1]).id;
}

const withJob = (state: DepotState, ref: string, edit: (job: Job) => Job): DepotState => ({
  ...state,
  jobs: state.jobs.map((j) => (j.ref === ref ? edit(j) : j)),
});

function reschedulable(state: DepotState, ref: string): Job {
  const job = state.jobs.find((j) => j.ref === ref);
  if (!job) throw new Error(`No job ${ref}`);
  if (!canReschedule(state, job)) throw new Error(`${ref} can no longer be rescheduled`);
  return job;
}

/**
 * Drops a job on a crew's day (PRD §6.1): it becomes "Collection scheduled".
 * A job new to the board gets a truck picked for it; one moved between cells keeps its
 * truck while that truck is free, and dropping it back on its own cell changes nothing.
 */
export function scheduleCollection(state: DepotState, ref: string, crewId: CrewId, day: SimTime): DepotState {
  const job = reschedulable(state, ref);
  const current = job.collection;
  if (current && current.crewId === crewId && dayStartOf(current.start) === day) return state;
  const window = collectionWindow(state, job, crewId, day);
  if (!window) throw new Error(`Too late to schedule ${ref} on that day`);
  const truckId =
    current && truckFree(state, job, current.truckId, window) ? current.truckId : pickTruck(state, job, window);
  return withJob(state, ref, (j) => ({ ...j, status: "collection-scheduled", collection: { crewId, truckId, ...window } }));
}

/** Puts a scheduled collection on another truck. */
export function assignTruck(state: DepotState, ref: string, truckId: TruckId): DepotState {
  const job = reschedulable(state, ref);
  if (!job.collection) throw new Error(`${ref} is not scheduled`);
  return withJob(state, ref, (j) => ({ ...j, collection: { ...job.collection!, truckId } }));
}

/** Takes a job off the board, back to the tray as "Booked". */
export function unscheduleCollection(state: DepotState, ref: string): DepotState {
  reschedulable(state, ref);
  return withJob(state, ref, (j) => ({ ...j, status: "booked", collection: null }));
}

export interface BoardJob {
  job: Job;
  /** Whether it can still be dragged. */
  movable: boolean;
  /** What is wrong with this collection, if anything. */
  conflicts: string[];
}

export interface CrewBoard {
  /** Midnight on each working day of the sim week, Mon–Sat. */
  days: SimTime[];
  /** Crews A–E, each with its collections per day, earliest first. */
  rows: { crew: Crew; missing: MissingRole[]; cells: BoardJob[][] }[];
  /** Booked jobs waiting for a crew, oldest booking first. */
  tray: BoardJob[];
  conflicts: Conflict[];
}

/** The weekly crew board (PRD §6.1): crews × Mon–Sat, plus the tray of unscheduled jobs. */
export function crewBoard(state: DepotState): CrewBoard {
  const monday = weekStartOf(state.simTime);
  const days = Array.from({ length: BOARD_DAYS }, (_, i) => monday + i * DAY);
  const conflicts = findConflicts(state);
  const boardJob = (job: Job): BoardJob => ({
    job,
    movable: canReschedule(state, job),
    conflicts: conflicts.filter((c) => c.jobRefs.includes(job.ref)).map((c) => conflictMessage(state, c)),
  });
  const scheduled = state.jobs
    .filter((j): j is Booked => j.collection !== null && j.collection.start >= monday && j.collection.start < monday + WEEK)
    .sort((a, b) => a.collection.start - b.collection.start);

  return {
    days,
    rows: state.crews.map((crew) => ({
      crew,
      missing: missingRoles(crew),
      cells: days.map((day) =>
        scheduled
          .filter((j) => j.collection.crewId === crew.id && dayStartOf(j.collection.start) === day)
          .map(boardJob),
      ),
    })),
    tray: state.jobs
      .filter((j) => j.status === "booked")
      .sort((a, b) => a.bookedAt - b.bookedAt)
      .map(boardJob),
    conflicts,
  };
}
