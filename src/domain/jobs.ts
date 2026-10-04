import { JOB_STAGES } from "./overview";
import { DAY } from "./time";
import { locationLabel } from "./warehouse";
import {
  JOB_STATUS_LABEL,
  type ContainerStatus,
  type CrewId,
  type CrewMember,
  type DepotState,
  type Job,
  type JobStatus,
  type SimTime,
  type Truck,
} from "./types";

export interface JobRow {
  ref: string;
  customer: string;
  /** London suburb the goods are collected from. */
  fromSuburb: string;
  /** Sydney suburb they are delivered to. */
  toSuburb: string;
  surveyM3: number;
  vaultCount: number;
  status: JobStatus;
  /** Whole days since receiving, for jobs whose vaults are in the racks; otherwise null. */
  daysInStore: number | null;
}

/** Jobs in store longer than this many days without allocation raise a long-storage alert (PRD §6.5). */
export const LONG_STORAGE_DAYS = 30;

export type JobSortKey = "ref" | "customer" | "status" | "surveyM3" | "daysInStore";

export interface JobListQuery {
  /** Only jobs at this lifecycle stage; omit for all. */
  status?: JobStatus;
  /** Defaults to ref, ascending. */
  sort?: { key: JobSortKey; dir: "asc" | "desc" };
}

const IN_STORE: JobStatus[] = ["in-warehouse", "allocated"];

const daysInStore = (job: Job, now: number) =>
  IN_STORE.includes(job.status) && job.receivedAt !== null ? Math.floor((now - job.receivedAt) / DAY) : null;

const compare: Record<JobSortKey, (a: JobRow, b: JobRow) => number> = {
  ref: (a, b) => a.ref.localeCompare(b.ref),
  customer: (a, b) => a.customer.localeCompare(b.customer),
  status: (a, b) => JOB_STAGES.indexOf(a.status) - JOB_STAGES.indexOf(b.status),
  surveyM3: (a, b) => a.surveyM3 - b.surveyM3,
  daysInStore: (a, b) => a.daysInStore! - b.daysInStore!,
};

/** The Jobs panel's rows (PRD §5.1), filtered by stage and sorted; ties fall back to ref order. */
export function listJobs(state: DepotState, { status, sort }: JobListQuery = {}): JobRow[] {
  const { key, dir } = sort ?? { key: "ref", dir: "asc" };
  const sign = dir === "asc" ? 1 : -1;
  return state.jobs
    .filter((j) => !status || j.status === status)
    .map((j) => ({
      ref: j.ref,
      customer: j.customer,
      fromSuburb: j.collectionAddress.suburb,
      toSuburb: j.deliverySuburb,
      surveyM3: j.surveyM3,
      vaultCount: j.vaultCount,
      status: j.status,
      daysInStore: daysInStore(j, state.simTime),
    }))
    .sort((a, b) => {
      // Jobs not in store have no age; they trail either way rather than flip to the top.
      if (key === "daysInStore" && (a.daysInStore === null) !== (b.daysInStore === null)) {
        return a.daysInStore === null ? 1 : -1;
      }
      const bothAgeless = key === "daysInStore" && a.daysInStore === null;
      return (bothAgeless ? 0 : sign * compare[key](a, b)) || compare.ref(a, b);
    });
}

export interface StepperStep {
  stage: JobStatus;
  label: string;
  state: "done" | "current" | "upcoming";
  /** When the job reached this stage, where the job records it; null for stages not reached or not dated. */
  at: SimTime | null;
}

export interface JobDetail {
  job: Job;
  /** The job's vaults in order, with where each one stands. */
  vaults: { id: string; location: string; cargoM3: number; grossKg: number }[];
  /** The WareTrack-style status stepper: one step per lifecycle stage. */
  stepper: StepperStep[];
  /** The crew and truck booked for the collection, once scheduled. */
  crew: { id: CrewId; lead: string; members: CrewMember[] } | null;
  truck: Truck | null;
  /** The container the job is allocated to, loaded in or sailed in, with its sailing. */
  container: { id: string; status: ContainerStatus; vessel: string; voyage: string; sailsAt: SimTime } | null;
}

/** Everything the job detail view shows (PRD §6.4), or null if there is no such job. */
export function jobDetail(state: DepotState, ref: string): JobDetail | null {
  const job = state.jobs.find((j) => j.ref === ref);
  if (!job) return null;
  const stage = JOB_STAGES.indexOf(job.status);
  const crew = job.collection && state.crews.find((c) => c.id === job.collection!.crewId);
  const container = job.containerId && state.containers.find((c) => c.id === job.containerId);
  const sailing = container && state.sailings.find((s) => s.id === container.sailingId)!;
  const reachedAt: Partial<Record<JobStatus, SimTime | null>> = {
    booked: job.bookedAt,
    "collection-scheduled": job.collection?.start,
    collected: job.collection?.end,
    "in-warehouse": job.receivedAt,
    sailed: sailing ? sailing.sailsAt : null,
  };

  return {
    job,
    vaults: state.vaults
      .filter((v) => v.jobRef === ref)
      .map((v) => ({ id: v.id, location: locationLabel(v.location), cargoM3: v.cargoM3, grossKg: v.grossKg })),
    stepper: JOB_STAGES.map((s, i) => ({
      stage: s,
      label: JOB_STATUS_LABEL[s],
      state: i < stage ? "done" : i === stage ? "current" : "upcoming",
      at: i <= stage ? (reachedAt[s] ?? null) : null,
    })),
    crew: crew
      ? { id: crew.id, lead: crew.members.find((m) => m.lead)?.name ?? "No lead", members: crew.members }
      : null,
    truck: (job.collection && state.trucks.find((t) => t.id === job.collection!.truckId)) ?? null,
    container:
      container && sailing
        ? { id: container.id, status: container.status, vessel: sailing.vessel, voyage: sailing.voyage, sailsAt: sailing.sailsAt }
        : null,
  };
}
