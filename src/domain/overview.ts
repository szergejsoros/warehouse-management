import { ALL_SLOTS } from "./slots";
import { DAY, WEEK, weekStartOf } from "./time";
import { JOB_STATUS_LABEL, type DepotState, type JobStatus, type SimTime } from "./types";

/** Lifecycle order (PRD §3), oldest stage first. */
export const JOB_STAGES = Object.keys(JOB_STATUS_LABEL) as JobStatus[];

/** Job count per lifecycle stage, keyed in lifecycle order (Status Overview card). */
export function jobsByStage(state: DepotState): Record<JobStatus, number> {
  const counts = Object.fromEntries(JOB_STAGES.map((s) => [s, 0])) as Record<JobStatus, number>;
  for (const job of state.jobs) counts[job.status]++;
  return counts;
}

export interface ForecastWeek {
  /** Midnight on the week's Monday. */
  weekStart: SimTime;
  /** Vaults collected (or due to be) that week. */
  inbound: number;
  /** Vaults in containers sailing that week. */
  outbound: number;
  current: boolean;
}

/**
 * Vaults inbound vs outbound per week (Shipping forecast card), from two weeks
 * back to one week ahead. Past weeks are actuals; this week and next mix actuals
 * with what is scheduled or allocated so far.
 */
export function shippingForecast(state: DepotState): ForecastWeek[] {
  const thisWeek = weekStartOf(state.simTime);
  const weeks = [-2, -1, 0, 1].map((offset) => ({
    weekStart: thisWeek + offset * WEEK,
    inbound: 0,
    outbound: 0,
    current: offset === 0,
  }));
  const weekOf = (t: SimTime) => weeks.find((w) => t >= w.weekStart && t < w.weekStart + WEEK);

  const sailsAt = new Map(
    state.containers.map((c) => [c.id, state.sailings.find((s) => s.id === c.sailingId)!.sailsAt]),
  );
  for (const job of state.jobs) {
    if (job.collection) {
      const week = weekOf(job.collection.end);
      if (week) week.inbound += job.vaultCount;
    }
    if (job.containerId) {
      const week = weekOf(sailsAt.get(job.containerId)!);
      if (week) week.outbound += job.vaultCount;
    }
  }
  return weeks;
}

/** This week's collections, today's, and how many have finished by now (Collections card). */
export function collectionsProgress(state: DepotState): { thisWeek: number; today: number; done: number } {
  const weekStart = weekStartOf(state.simTime);
  const today = state.simTime - (state.simTime % DAY);
  const week = state.jobs
    .map((j) => j.collection)
    .filter((c) => c !== null)
    .filter((c) => c.start >= weekStart && c.start < weekStart + WEEK);
  return {
    thisWeek: week.length,
    today: week.filter((c) => c.start >= today && c.start < today + DAY).length,
    done: week.filter((c) => c.end <= state.simTime).length,
  };
}

const QUARANTINE_SLOT_IDS = new Set(ALL_SLOTS.filter((s) => s.kind === "quarantine").map((s) => s.id));

/** The Storage card's breakdown: goods waiting at the dock, in quarantine, and allocated to sail. */
export function storageSummary(state: DepotState) {
  const atDock = state.jobs.filter((j) => j.status === "collected");
  const vaultsOf = (jobs: typeof state.jobs) => jobs.reduce((n, j) => n + j.vaultCount, 0);
  return {
    atDock: { jobs: atDock.length, vaults: vaultsOf(atDock) },
    quarantined: state.vaults.filter((v) => v.location.kind === "slot" && QUARANTINE_SLOT_IDS.has(v.location.slotId))
      .length,
    allocated: vaultsOf(state.jobs.filter((j) => j.status === "allocated")),
  };
}
