/**
 * Domain model for GRX Relo Depot (PRD §3).
 *
 * Sim times are depot wall-clock times encoded as UTC epoch milliseconds, so
 * "Mon 5 Oct 2026 07:00" is `Date.UTC(2026, 9, 5, 7, 0)`. Always format them
 * with `timeZone: "UTC"`; this keeps the demo free of DST and machine-locale drift.
 */
export type SimTime = number;

/** Job lifecycle, interactive up to `sailed` (PRD §3). */
export type JobStatus =
  | "booked"
  | "collection-scheduled"
  | "collected"
  | "in-warehouse"
  | "allocated"
  | "loaded"
  | "sailed";

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  booked: "Booked",
  "collection-scheduled": "Collection scheduled",
  collected: "Collected",
  "in-warehouse": "In warehouse",
  allocated: "Allocated",
  loaded: "Loaded",
  sailed: "Sailed",
};

export interface Address {
  street: string;
  suburb: string;
  postcode: string;
}

export interface CollectionBooking {
  crewId: CrewId;
  truckId: TruckId;
  start: SimTime;
  end: SimTime;
}

export interface Job {
  /** "GRX-24xxx"; also the job's id. */
  ref: string;
  customer: string;
  collectionAddress: Address;
  /** Sydney suburb the goods are delivered to. */
  deliverySuburb: string;
  surveyM3: number;
  estWeightKg: number;
  /** Vaults planned from the survey; confirmed on receiving. */
  vaultCount: number;
  status: JobStatus;
  bookedAt: SimTime;
  collection: CollectionBooking | null;
  receivedAt: SimTime | null;
  /** Container the job is allocated, loaded or sailed in. */
  containerId: string | null;
  notes: string[];
  damage: boolean;
}

export type RackLetter = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J";

export type VaultLocation =
  | { kind: "slot"; slotId: string }
  | { kind: "container"; containerId: string; position: number };

export interface Vault {
  /** "<job ref>-V<n>", e.g. "GRX-24017-V2". */
  id: string;
  jobRef: string;
  location: VaultLocation;
  /** Cargo volume, ≤ 7 m³ nominal. */
  cargoM3: number;
  /** Gross weight, 400–900 kg. */
  grossKg: number;
}

export type RackSlot =
  | { id: string; kind: "rack"; rack: RackLetter; bay: number; level: number }
  | { id: string; kind: "quarantine"; bay: number };

export type CrewId = "A" | "B" | "C" | "D" | "E";
export type CrewRole = "driver" | "porter" | "packer";

export interface CrewMember {
  name: string;
  role: CrewRole;
  lead: boolean;
}

export interface Crew {
  id: CrewId;
  members: CrewMember[];
}

export type TruckId = "T1" | "T2" | "T3" | "T4";

export interface Truck {
  id: TruckId;
  reg: string;
  kind: "7.5t" | "18t";
  capacityM3: number;
}

export interface Sailing {
  id: string;
  vessel: string;
  voyage: string;
  /** Cut-off = sail time − 3 days. */
  cutoffAt: SimTime;
  sailsAt: SimTime;
  etaAt: SimTime;
}

export type ContainerStatus = "open" | "loaded" | "sailed";

export const CONTAINER_STATUS_LABEL: Record<ContainerStatus, string> = { open: "Open", loaded: "Loaded", sailed: "Sailed" };

export interface Container {
  /** "GRXU-4xx". */
  id: string;
  type: "40HC";
  sailingId: string;
  status: ContainerStatus;
  positions: number;
  nominalM3: number;
  maxPayloadKg: number;
  /** Still open when its sailing's cut-off passed: it will be shut out at sail time. */
  cutoffMissed: boolean;
}

export type AlertType =
  | "cutoff-approaching"
  | "cutoff-missed"
  | "scheduling-conflict"
  | "long-storage"
  | "damage"
  | "overweight";

export const ALERT_TYPE_LABEL: Record<AlertType, string> = {
  "cutoff-approaching": "Cut-off approaching",
  "cutoff-missed": "Missed cut-off",
  "scheduling-conflict": "Scheduling conflict",
  "long-storage": "Long storage",
  damage: "Damaged",
  overweight: "Overweight",
};

export type AlertSeverity = "warning" | "critical";

export interface Alert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  target: { kind: "job" | "container" | "truck" | "crew"; id: string };
  createdAt: SimTime;
}

/** The whole persisted depot world. */
export interface DepotState {
  site: { code: string; name: string };
  simTime: SimTime;
  jobs: Job[];
  vaults: Vault[];
  crews: Crew[];
  trucks: Truck[];
  sailings: Sailing[];
  containers: Container[];
}
