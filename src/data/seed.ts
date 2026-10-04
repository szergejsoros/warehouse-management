import { ALL_SLOTS, BAYS_PER_RACK, LEVELS_PER_BAY, quarantineSlotId } from "@/domain/slots";
import { DAY, HOUR, MINUTE } from "@/domain/time";
import type {
  CollectionBooking,
  Container,
  Crew,
  CrewId,
  DepotState,
  Job,
  JobStatus,
  Sailing,
  SimTime,
  Truck,
  TruckId,
  Vault,
  VaultLocation,
} from "@/domain/types";
import { FIRST_NAMES, LONDON_STREETS, LONDON_SUBURBS, SURNAMES, SYDNEY_SUBURBS, VESSELS } from "./names";

/** Fixed seed so every run (and every "Reset demo") builds the same world. */
export const SEED = 24_101;

/** Midnight at the start of the seed week (Mon 5 Oct 2026). */
const WEEK_START: SimTime = Date.UTC(2026, 9, 5);

/** Mon 5 Oct 2026 07:00, depot wall-clock (see `SimTime`). */
export const SIM_START: SimTime = WEEK_START + 7 * HOUR;

/** Time `day` days after the seed week's Monday (negative = earlier), at hh:mm. */
const at = (day: number, hour: number, minute = 0): SimTime => WEEK_START + day * DAY + hour * HOUR + minute * MINUTE;

/** mulberry32: tiny deterministic PRNG returning floats in [0, 1). */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const CREWS: Crew[] = [
  {
    id: "A",
    members: [
      { name: "Gary Whitfield", role: "driver", lead: true },
      { name: "Kofi Mensah", role: "porter", lead: false },
      { name: "Liam Doherty", role: "packer", lead: false },
    ],
  },
  {
    id: "B",
    members: [
      { name: "Priya Sandhu", role: "driver", lead: true },
      { name: "Tomasz Nowak", role: "porter", lead: false },
      { name: "Callum Reid", role: "porter", lead: false },
      { name: "Aisha Bello", role: "packer", lead: false },
    ],
  },
  {
    id: "C",
    members: [
      { name: "Dean Hollis", role: "driver", lead: true },
      { name: "Marek Kowalski", role: "packer", lead: false },
    ],
  },
  {
    id: "D",
    members: [
      { name: "Shaun O'Leary", role: "driver", lead: true },
      { name: "Femi Adeyemi", role: "porter", lead: false },
      { name: "Rosie Chapman", role: "packer", lead: false },
    ],
  },
  {
    id: "E",
    members: [
      { name: "Nathan Price", role: "driver", lead: true },
      { name: "Bartek Zielinski", role: "porter", lead: false },
      { name: "Hannah Walsh", role: "packer", lead: false },
      { name: "Jordan Ellis", role: "porter", lead: false },
    ],
  },
];

const TRUCKS: Truck[] = [
  { id: "T1", reg: "GX21 RLO", kind: "7.5t", capacityM3: 35 },
  { id: "T2", reg: "GX22 RLO", kind: "7.5t", capacityM3: 35 },
  { id: "T3", reg: "GN70 RLO", kind: "18t", capacityM3: 60 },
  { id: "T4", reg: "GN71 RLO", kind: "18t", capacityM3: 60 },
];

/** Total vaults in rack slots or quarantine bays at sim start (PRD §4). */
const VAULTS_IN_STORE = 287;
/** Racks A and B are packed solid; free space starts in rack C, nearest the dock. */
const FULL_RACKS = 2;
/** Filler stock is at most this old, so only the one long-storage job passes 30 days this week. */
const MAX_FILLER_AGE_DAYS = 21;

/** ISO week of the seed Monday; sailings are named after the week they sail in. */
const SEED_WEEK = 41;

/** The weekly London Gateway → Sydney sailing, `weeks` weeks from this Saturday. */
function weeklySailing(weeks: number): Sailing {
  const sailsAt = at(5 + 7 * weeks, 13);
  const week = SEED_WEEK + weeks;
  return {
    id: `S26-${week}`,
    vessel: VESSELS[(week * 5) % VESSELS.length],
    voyage: `${week}S`,
    cutoffAt: sailsAt - 3 * DAY,
    sailsAt,
    etaAt: sailsAt + 45 * DAY,
  };
}

const container40HC = (id: string, sailingId: string, status: Container["status"]): Container => ({
  id,
  type: "40HC",
  sailingId,
  status,
  positions: 8,
  nominalM3: 56,
  maxPayloadKg: 26_500,
});

/** A job that is in the warehouse at sim start, before refs and slots are assigned. */
interface StoredJobSpec {
  cargo: number[];
  receivedAt: SimTime;
  status: Extract<JobStatus, "in-warehouse" | "allocated">;
  containerId?: string;
  notes?: string[];
  damage?: boolean;
  /** Index of a vault routed to a quarantine bay. */
  quarantineVault?: number;
}

export function generateSeed(): DepotState {
  const rand = mulberry32(SEED);
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const decimal = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 10) / 10;
  const pick = <T>(items: ArrayLike<T>): T => items[Math.floor(rand() * items.length)];
  const shuffle = <T>(items: T[]): T[] => {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  };

  /** A working day (Mon–Sat) between `minAgo` and `maxAgo` days before the seed Monday. */
  const pastWorkday = (minAgo: number, maxAgo: number) => {
    const day = -int(minAgo, maxAgo);
    return ((day % 7) + 7) % 7 === 6 ? day - 1 : day;
  };

  const usedNames = new Set<string>();
  const customerName = () => {
    for (;;) {
      const name = `${pick(FIRST_NAMES)} ${pick(SURNAMES)}`;
      if (!usedNames.has(name)) {
        usedNames.add(name);
        return name;
      }
    }
  };

  let nextRef = 24_001;
  const jobs: Job[] = [];
  const vaults: Vault[] = [];

  const newJob = (fields: {
    status: JobStatus;
    surveyM3: number;
    estWeightKg: number;
    vaultCount: number;
    collection: CollectionBooking | null;
    receivedAt?: SimTime;
    containerId?: string;
    notes?: string[];
    damage?: boolean;
    bookedAt?: SimTime;
  }): Job => {
    const area = pick(LONDON_SUBURBS);
    const job: Job = {
      ref: `GRX-${nextRef++}`,
      customer: customerName(),
      collectionAddress: {
        street: `${int(2, 180)} ${pick(LONDON_STREETS)}`,
        suburb: area.suburb,
        postcode: `${area.district} ${int(1, 9)}${pick("ABDEFGHJLNPQRSTUWXYZ")}${pick("ABDEFGHJLNPQRSTUWXYZ")}`,
      },
      deliverySuburb: pick(SYDNEY_SUBURBS),
      surveyM3: fields.surveyM3,
      estWeightKg: fields.estWeightKg,
      vaultCount: fields.vaultCount,
      status: fields.status,
      bookedAt: fields.bookedAt ?? (fields.collection?.start ?? SIM_START) - int(7, 28) * DAY,
      collection: fields.collection,
      receivedAt: fields.receivedAt ?? null,
      containerId: fields.containerId ?? null,
      notes: fields.notes ?? [],
      damage: fields.damage ?? false,
    };
    jobs.push(job);
    return job;
  };

  /** A completed collection that ended at `endAt`. */
  const pastCollection = (endAt: SimTime, surveyM3: number): CollectionBooking => ({
    crewId: pick(CREWS).id,
    truckId: surveyM3 > 35 ? pick(["T3", "T4"] as const) : pick(TRUCKS).id,
    start: endAt - int(4, 7) * HOUR,
    end: endAt,
  });

  const grossKg = (cargoM3: number) => Math.min(900, Math.max(400, Math.round(180 + cargoM3 * int(60, 110))));
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
  const toTenKg = (kg: number) => Math.round(kg / 10) * 10;

  /** A received job: the job plus one vault per `cargo` entry, placed by `locate`. */
  const addVaultedJob = (
    cargo: number[],
    fields: {
      status: Extract<JobStatus, "in-warehouse" | "allocated" | "sailed">;
      receivedAt: SimTime;
      containerId?: string;
      notes?: string[];
      damage?: boolean;
    },
    locate: (vaultIndex: number) => VaultLocation,
  ) => {
    const weights = cargo.map(grossKg);
    const surveyM3 = Math.round(sum(cargo) * 10) / 10;
    const job = newJob({
      ...fields,
      surveyM3,
      estWeightKg: toTenKg(sum(weights)),
      vaultCount: cargo.length,
      collection: pastCollection(fields.receivedAt, surveyM3),
    });
    cargo.forEach((cargoM3, i) =>
      vaults.push({ id: `${job.ref}-V${i + 1}`, jobRef: job.ref, location: locate(i), cargoM3, grossKg: weights[i] }),
    );
  };

  /** A job not yet received: its vault count is planned from the survey (~6 m³ per vault). */
  const addSurveyedJob = (
    status: Extract<JobStatus, "booked" | "collection-scheduled" | "collected">,
    surveyM3: number,
    collection: CollectionBooking | null,
    bookedAt?: SimTime,
  ) =>
    newJob({
      status,
      surveyM3,
      estWeightKg: toTenKg(surveyM3 * int(110, 140)),
      vaultCount: Math.ceil(surveyM3 / 6),
      collection,
      bookedAt,
    });

  // ── On the water: one container on each of the last 6 weekly sailings (GRXU-411…416)
  const sailings: Sailing[] = [];
  const containers: Container[] = [];
  for (let weeks = -6; weeks <= -1; weeks++) {
    const sailing = weeklySailing(weeks);
    const container = container40HC(`GRXU-${417 + weeks}`, sailing.id, "sailed");
    sailings.push(sailing);
    containers.push(container);
    let position = 1;
    let vaultsLeft = int(7, 8);
    while (vaultsLeft > 0) {
      const cargo = Array.from({ length: Math.min(vaultsLeft, int(2, 4)) }, () => decimal(6.0, 6.9));
      vaultsLeft -= cargo.length;
      addVaultedJob(
        cargo,
        { status: "sailed", receivedAt: at(5 + 7 * weeks - int(10, 30), int(11, 17)), containerId: container.id },
        () => ({ kind: "container", containerId: container.id, position: position++ }),
      );
    }
  }

  // ── In store: hand-placed scenario jobs, then filler up to 287 vaults ───────
  const scenario: StoredJobSpec[] = [
    // Allocated to GRXU-401 for the next sailing: 7 vaults, 43.7 m³ = 78% of 56 m³.
    { cargo: [6.4, 6.2, 6.3, 6.1], receivedAt: at(-24, 11), status: "allocated", containerId: "GRXU-401" },
    { cargo: [6.2, 6.3, 6.2], receivedAt: at(-19, 14), status: "allocated", containerId: "GRXU-401" },
    // Allocated to GRXU-402 for the following sailing: 3 vaults, 17.4 m³ = 31%.
    { cargo: [5.9, 5.7, 5.8], receivedAt: at(-12, 15), status: "allocated", containerId: "GRXU-402" },
    // Long storage: received 41 days ago and still not allocated.
    {
      cargo: [5.6, 6.1],
      receivedAt: at(-42, 13),
      status: "in-warehouse",
      notes: ["Customer's Sydney settlement delayed; holding until further notice."],
    },
    // Damage noted at receiving; the damaged vault sits in quarantine.
    {
      cargo: [6.0, 5.4, 4.8],
      receivedAt: at(-6, 16),
      status: "in-warehouse",
      damage: true,
      quarantineVault: 2,
      notes: ["Dresser corner split and glass-front cabinet cracked on arrival. Photographed; vault 3 in quarantine."],
    },
    // Single-vault jobs that let a load plan top a container up past 90%.
    { cargo: [6.9], receivedAt: at(-20, 12), status: "in-warehouse" },
    { cargo: [6.8], receivedAt: at(-17, 10), status: "in-warehouse" },
  ];

  const fillers: StoredJobSpec[] = [];
  let remaining = VAULTS_IN_STORE - scenario.reduce((n, s) => n + s.cargo.length, 0);
  while (remaining > 0) {
    const r = rand();
    const count = Math.min(remaining, r < 0.12 ? 1 : r < 0.37 ? 2 : r < 0.67 ? 3 : r < 0.87 ? 4 : 5);
    remaining -= count;
    fillers.push({
      cargo: Array.from({ length: count }, () => decimal(4.2, 6.9)),
      receivedAt: at(pastWorkday(1, MAX_FILLER_AGE_DAYS), int(11, 17), pick([0, 15, 30, 45])),
      status: "in-warehouse",
    });
  }

  const stored = [...scenario, ...fillers].sort((a, b) => a.receivedAt - b.receivedAt);

  // Oldest stock fills racks A–B solid; the rest spreads through C–J with gaps.
  const rackSlots = ALL_SLOTS.filter((s) => s.kind === "rack").map((s) => s.id);
  const quarantined = stored.filter((s) => s.quarantineVault !== undefined).length;
  const fullCount = BAYS_PER_RACK * LEVELS_PER_BAY * FULL_RACKS;
  const tail = rackSlots.slice(fullCount);
  const freeInTail = rackSlots.length - (VAULTS_IN_STORE - quarantined);
  const free = new Set(shuffle([...tail.keys()]).slice(0, freeInTail));
  const occupied = [...rackSlots.slice(0, fullCount), ...tail.filter((_, i) => !free.has(i))];
  let nextSlot = 0;
  let nextQuarantine = 1;

  for (const { cargo, quarantineVault, ...fields } of stored) {
    addVaultedJob(cargo, fields, (i) => ({
      kind: "slot",
      slotId: i === quarantineVault ? quarantineSlotId(nextQuarantine++) : occupied[nextSlot++],
    }));
  }

  // ── Inbound at dock: collected on Saturday, waiting to be received ─────────
  // The first holds 3 vaults, so receiving it takes the depot to 290/400.
  for (const [surveyM3, endAt] of [
    [17.6, at(-2, 13)],
    [11.2, at(-2, 15, 30)],
  ]) {
    addSurveyedJob("collected", surveyM3, pastCollection(endAt, surveyM3));
  }

  // ── This week's collections: 14 across crews A–E, with T3 double-booked on Thursday.
  // Crew B is left free on Tuesday for the scheduling demo.
  const week: [day: number, crewId: CrewId, truckId: TruckId, start: number, end: number][] = [
    [0, "A", "T1", 8, 13],
    [0, "C", "T3", 9, 16],
    [0, "E", "T4", 8, 15],
    [1, "A", "T3", 8, 14],
    [1, "D", "T1", 9, 14],
    [2, "B", "T2", 8, 13],
    [2, "C", "T3", 8, 15],
    [2, "E", "T4", 9, 16],
    [3, "A", "T3", 8, 14],
    [3, "D", "T3", 10, 16],
    [3, "B", "T2", 9, 14],
    [4, "C", "T1", 8, 13],
    [4, "E", "T4", 8, 15],
    [5, "D", "T2", 8, 12],
  ];
  for (const [day, crewId, truckId, start, end] of week) {
    const capacity = TRUCKS.find((t) => t.id === truckId)!.capacityM3;
    addSurveyedJob("collection-scheduled", decimal(8, capacity - 4), {
      crewId,
      truckId,
      start: at(day, start),
      end: at(day, end),
    });
  }

  // ── Booked but not yet scheduled: the crew board's side tray ───────────────
  for (let i = 0; i < 4; i++) {
    addSurveyedJob("booked", decimal(10, 30), null, SIM_START - int(1, 5) * DAY - int(1, 8) * HOUR);
  }

  // ── Upcoming sailings: cut-off Wed 7 Oct 13:00 and Wed 14 Oct 13:00 ──────────
  const [next, following] = [weeklySailing(0), weeklySailing(1)];
  sailings.push(next, following);
  containers.push(container40HC("GRXU-401", next.id, "open"), container40HC("GRXU-402", following.id, "open"));

  return {
    site: { code: "LDN-01", name: "Park Royal" },
    simTime: SIM_START,
    jobs,
    vaults,
    crews: structuredClone(CREWS),
    trucks: structuredClone(TRUCKS),
    sailings,
    containers,
  };
}
