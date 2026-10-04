import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import {
  allocateJob,
  containerPositions,
  fillStats,
  loadAndSeal,
  readyJobs,
  releaseJob,
  suggestLoad,
} from "./consolidation";
import type { DepotState } from "./types";

const seed = generateSeed();

describe("fillStats", () => {
  it("measures GRXU-401's allocated vaults: 43.7 m³ of 56 is 78%, 7 of 8 positions", () => {
    const fill = fillStats(seed, "GRXU-401");
    expect(fill.cargoM3).toBeCloseTo(43.7);
    expect(fill.fillPct).toBeCloseTo(78.04, 1);
    expect(fill.positionsUsed).toBe(7);
  });

  it("weighs every allocated vault's gross kg", () => {
    const refs = new Set(seed.jobs.filter((j) => j.containerId === "GRXU-402").map((j) => j.ref));
    const vaults = seed.vaults.filter((v) => refs.has(v.jobRef));
    expect(vaults).toHaveLength(3);
    const heavy = { ...seed, vaults: seed.vaults.map((v) => (refs.has(v.jobRef) ? { ...v, grossKg: 900 } : v)) };
    expect(fillStats(heavy, "GRXU-402").grossKg).toBe(2700);
  });

  it("is empty for a container with nothing allocated", () => {
    const empty = { ...seed, jobs: seed.jobs.map((j) => (j.containerId === "GRXU-402" ? { ...j, containerId: null, status: "in-warehouse" as const } : j)) };
    expect(fillStats(empty, "GRXU-402")).toEqual({ cargoM3: 0, fillPct: 0, grossKg: 0, positionsUsed: 0 });
  });
});

describe("suggestLoad", () => {
  it("tops GRXU-401 up to at least 90% within 8 positions and 26,500 kg", () => {
    const fill = fillStats(suggestLoad(seed, "GRXU-401"), "GRXU-401");
    expect(fill.fillPct).toBeGreaterThanOrEqual(90);
    expect(fill.positionsUsed).toBeLessThanOrEqual(8);
    expect(fill.grossKg).toBeLessThanOrEqual(26_500);
  });

  it("keeps what is already allocated and marks the added jobs Allocated", () => {
    const before = seed.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref);
    const after = suggestLoad(seed, "GRXU-401");
    const added = after.jobs.filter((j) => j.containerId === "GRXU-401" && !before.includes(j.ref));
    expect(after.jobs.filter((j) => before.includes(j.ref)).every((j) => j.containerId === "GRXU-401")).toBe(true);
    expect(added.length).toBeGreaterThan(0);
    expect(added.every((j) => j.status === "allocated")).toBe(true);
  });

  it("takes the oldest jobs in storage first", () => {
    // Four one-vault jobs, received on days 1–4; room for two.
    const state = world([
      { ref: "J-NEW", day: 4, vaults: [[5, 500]] },
      { ref: "J-OLDEST", day: 1, vaults: [[5, 500]] },
      { ref: "J-NEWER", day: 3, vaults: [[5, 500]] },
      { ref: "J-OLDER", day: 2, vaults: [[5, 500]] },
    ], { positions: 2 });
    expect(allocated(suggestLoad(state, "BOX"))).toEqual(["J-OLDEST", "J-OLDER"]);
  });

  it("never splits a job: one that doesn't fit whole is skipped for a younger one that does", () => {
    const state = world([
      { ref: "J-OLD-PAIR", day: 1, vaults: [[5, 500], [5, 500]] },
      { ref: "J-SINGLE", day: 2, vaults: [[5, 500]] },
    ], { positions: 1 });
    const after = suggestLoad(state, "BOX");
    expect(allocated(after)).toEqual(["J-SINGLE"]);
    expect(after.jobs.find((j) => j.ref === "J-OLD-PAIR")!.status).toBe("in-warehouse");
  });

  it("skips a job that would take the container over its max payload", () => {
    const state = world([
      { ref: "J-HEAVY", day: 1, vaults: [[5, 900]] },
      { ref: "J-LIGHT", day: 2, vaults: [[5, 400]] },
    ], { maxPayloadKg: 800 });
    expect(allocated(suggestLoad(state, "BOX"))).toEqual(["J-LIGHT"]);
  });

  it("skips a job that would take the container over its nominal m³", () => {
    const state = world([
      { ref: "J-BULKY", day: 1, vaults: [[7, 500]] },
      { ref: "J-SMALL", day: 2, vaults: [[4, 500]] },
    ], { nominalM3: 6 });
    expect(allocated(suggestLoad(state, "BOX"))).toEqual(["J-SMALL"]);
  });

  it("leaves jobs allocated to another container, and quarantined goods, where they are", () => {
    const state = world([
      { ref: "J-ELSEWHERE", day: 1, vaults: [[5, 500]], containerId: "OTHER" },
      { ref: "J-HELD", day: 2, vaults: [[5, 500]], quarantine: true },
      { ref: "J-READY", day: 3, vaults: [[5, 500]] },
    ]);
    const after = suggestLoad(state, "BOX");
    expect(allocated(after)).toEqual(["J-READY"]);
    expect(after.jobs.find((j) => j.ref === "J-ELSEWHERE")!.containerId).toBe("OTHER");
  });

  it("refuses a container that is no longer open", () => {
    const state = world([{ ref: "J", day: 1, vaults: [[5, 500]] }]);
    const loaded = { ...state, containers: state.containers.map((c) => ({ ...c, status: "loaded" as const })) };
    expect(() => suggestLoad(loaded, "BOX")).toThrow();
  });
});

describe("containerPositions", () => {
  it("plans GRXU-401's 7 allocated vaults into positions 1–7, leaving 8 empty", () => {
    const positions = containerPositions(seed, "GRXU-401");
    expect(positions).toHaveLength(8);
    expect(positions.map((p) => p?.state ?? null)).toEqual([...Array(7).fill("planned"), null]);
    const allocated = seed.vaults.filter((v) => seed.jobs.find((j) => j.ref === v.jobRef)!.containerId === "GRXU-401");
    expect(positions.slice(0, 7).map((p) => p!.vaultId)).toEqual(allocated.map((v) => v.id));
  });

  it("plans GRXU-402's 3 allocated vaults, the rest empty", () => {
    expect(containerPositions(seed, "GRXU-402").map((p) => p?.state ?? null)).toEqual([
      "planned",
      "planned",
      "planned",
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("keeps loaded vaults at their own positions and plans allocated ones around them", () => {
    const [first, ...rest] = seed.vaults.filter((v) => v.jobRef === allocatedJobRef("GRXU-402"));
    const loadedOne = {
      ...seed,
      vaults: seed.vaults.map((v) =>
        v.id === first.id ? { ...v, location: { kind: "container" as const, containerId: "GRXU-402", position: 1 } } : v,
      ),
    };
    const positions = containerPositions(loadedOne, "GRXU-402");
    expect(positions.slice(0, 4).map((p) => p && [p.vaultId, p.state])).toEqual([
      [first.id, "loaded"],
      [rest[0].id, "planned"],
      [rest[1].id, "planned"],
      null,
    ]);
  });

  it("shows a sailed container's vaults as loaded in their positions", () => {
    const positions = containerPositions(seed, "GRXU-411");
    expect(positions.filter(Boolean).every((p) => p!.state === "loaded")).toBe(true);
    expect(positions[0]).not.toBeNull();
  });
});

function allocatedJobRef(containerId: string) {
  return seed.jobs.find((j) => j.containerId === containerId)!.ref;
}

describe("readyJobs", () => {
  const state = () =>
    world([
      { ref: "J-MID", day: 2, vaults: [[6, 500], [6, 500]] },
      { ref: "J-OLD", day: 1, vaults: [[4, 500]] },
      { ref: "J-BIG", day: 3, vaults: [[7, 500], [7, 500], [7, 500]] },
      { ref: "J-OUT", day: 0, vaults: [[5, 500]], containerId: "BOX" },
    ]);

  it("lists unallocated jobs longest in storage first, with their m³, kg and vaults", () => {
    expect(readyJobs(state()).map((j) => [j.ref, j.cargoM3, j.grossKg, j.vaultCount])).toEqual([
      ["J-OLD", 4, 500, 1],
      ["J-MID", 12, 1000, 2],
      ["J-BIG", 21, 1500, 3],
    ]);
  });

  it("sorts largest first by m³", () => {
    expect(readyJobs(state(), "m3").map((j) => j.ref)).toEqual(["J-BIG", "J-MID", "J-OLD"]);
  });

  it("leaves out the seed's damaged job, whose vault is in quarantine", () => {
    const damaged = seed.jobs.find((j) => j.damage)!;
    expect(readyJobs(seed).some((j) => j.ref === damaged.ref)).toBe(false);
    expect(readyJobs(seed).length).toBe(seed.jobs.filter((j) => j.status === "in-warehouse").length - 1);
  });
});

describe("allocateJob", () => {
  it("allocates a ready job to a container", () => {
    const after = allocateJob(world([{ ref: "J", day: 1, vaults: [[5, 500]] }]), "J", "BOX");
    expect(after.jobs[0]).toMatchObject({ status: "allocated", containerId: "BOX" });
  });

  it("moves an allocated job to the other container, updating both", () => {
    // GRXU-401's second job: 3 vaults, 18.7 m³.
    const moved = seed.jobs.filter((j) => j.containerId === "GRXU-401")[1];
    const after = allocateJob(seed, moved.ref, "GRXU-402");
    expect(fillStats(after, "GRXU-401").positionsUsed).toBe(4);
    expect(fillStats(after, "GRXU-401").cargoM3).toBeCloseTo(25);
    expect(fillStats(after, "GRXU-402").positionsUsed).toBe(6);
    expect(fillStats(after, "GRXU-402").cargoM3).toBeCloseTo(36.1);
  });

  it("refuses a job that needs more vault positions than are free", () => {
    const state = world([{ ref: "J", day: 1, vaults: [[5, 500], [5, 500]] }], { positions: 1 });
    expect(() => allocateJob(state, "J", "BOX")).toThrow();
  });

  it("lets a job take the container over its max payload, which raises an overweight alert", () => {
    const after = allocateJob(world([{ ref: "J", day: 1, vaults: [[5, 900]] }], { maxPayloadKg: 800 }), "J", "BOX");
    expect(after.jobs[0].containerId).toBe("BOX");
  });

  it("refuses quarantined goods, a job that isn't in store, and a container that isn't open", () => {
    const state = world([
      { ref: "J-HELD", day: 1, vaults: [[5, 500]], quarantine: true },
      { ref: "J-READY", day: 2, vaults: [[5, 500]] },
    ]);
    expect(() => allocateJob(state, "J-HELD", "BOX")).toThrow();
    const sailed = { ...state, jobs: state.jobs.map((j) => ({ ...j, status: "sailed" as const })) };
    expect(() => allocateJob(sailed, "J-READY", "BOX")).toThrow();
    const loaded = { ...state, containers: state.containers.map((c) => ({ ...c, status: "loaded" as const })) };
    expect(() => allocateJob(loaded, "J-READY", "BOX")).toThrow();
  });
});

describe("loadAndSeal", () => {
  it("moves GRXU-401's allocated vaults out of the racks into its positions, and seals it Loaded", () => {
    const allocatedRefs = seed.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref);
    const vaultIds = seed.vaults.filter((v) => allocatedRefs.includes(v.jobRef)).map((v) => v.id);
    const sealed = loadAndSeal(seed, "GRXU-401");

    expect(sealed.containers.find((c) => c.id === "GRXU-401")!.status).toBe("loaded");
    expect(sealed.jobs.filter((j) => allocatedRefs.includes(j.ref)).map((j) => j.status)).toEqual(["loaded", "loaded"]);
    const loaded = sealed.vaults.filter((v) => vaultIds.includes(v.id)).map((v) => v.location);
    expect(loaded).toEqual(
      [1, 2, 3, 4, 5, 6, 7].map((position) => ({ kind: "container", containerId: "GRXU-401", position })),
    );
    // The racks free up: 7 fewer vaults in slots.
    const inSlots = (s: DepotState) => s.vaults.filter((v) => v.location.kind === "slot").length;
    expect(inSlots(sealed)).toBe(inSlots(seed) - 7);
    expect(containerPositions(sealed, "GRXU-401").map((p) => p?.state ?? null)).toEqual([
      ...Array(7).fill("loaded"),
      null,
    ]);
  });

  it("leaves other containers' jobs and vaults where they are", () => {
    const sealed = loadAndSeal(seed, "GRXU-401");
    expect(sealed.jobs.filter((j) => j.containerId === "GRXU-402").map((j) => j.status)).toEqual(["allocated"]);
    expect(fillStats(sealed, "GRXU-402")).toEqual(fillStats(seed, "GRXU-402"));
  });

  it("refuses once the sailing's cut-off has passed", () => {
    const atCutoff = { ...seed, simTime: Date.UTC(2026, 9, 7, 13) };
    expect(() => loadAndSeal(atCutoff, "GRXU-401")).toThrow(/cut-off/);
    expect(() => loadAndSeal({ ...seed, simTime: atCutoff.simTime - 1 }, "GRXU-401")).not.toThrow();
  });

  it("refuses an empty container, an overweight one, and one that isn't open", () => {
    const empty = {
      ...seed,
      jobs: seed.jobs.map((j) => (j.containerId === "GRXU-402" ? { ...j, containerId: null, status: "in-warehouse" as const } : j)),
    };
    expect(() => loadAndSeal(empty, "GRXU-402")).toThrow(/nothing/);

    const refs = new Set(seed.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref));
    const heavy = { ...seed, vaults: seed.vaults.map((v) => (refs.has(v.jobRef) ? { ...v, grossKg: 4000 } : v)) };
    expect(() => loadAndSeal(heavy, "GRXU-401")).toThrow(/payload/);

    expect(() => loadAndSeal(loadAndSeal(seed, "GRXU-401"), "GRXU-401")).toThrow(/loaded/);
  });
});

describe("after a missed cut-off", () => {
  const flagged = {
    ...seed,
    containers: seed.containers.map((c) => (c.id === "GRXU-401" ? { ...c, cutoffMissed: true } : c)),
  };

  it("refuses new allocations and suggested loads, but still lets jobs be taken back out", () => {
    const ready = readyJobs(flagged)[0].ref;
    expect(() => allocateJob(flagged, ready, "GRXU-401")).toThrow(/cut-off/);
    expect(() => suggestLoad(flagged, "GRXU-401")).toThrow(/cut-off/);
    const [first] = flagged.jobs.filter((j) => j.containerId === "GRXU-401");
    expect(releaseJob(flagged, first.ref).jobs.find((j) => j.ref === first.ref)!.status).toBe("in-warehouse");
  });
});

describe("releaseJob", () => {
  it("takes an allocated job back to the ready list", () => {
    const after = releaseJob(world([{ ref: "J", day: 1, vaults: [[5, 500]], containerId: "BOX" }]), "J");
    expect(after.jobs[0]).toMatchObject({ status: "in-warehouse", containerId: null });
    expect(readyJobs(after).map((j) => j.ref)).toEqual(["J"]);
  });

  it("refuses a job that isn't allocated", () => {
    expect(() => releaseJob(world([{ ref: "J", day: 1, vaults: [[5, 500]] }]), "J")).toThrow();
  });
});

interface JobSpec {
  ref: string;
  /** Day received; lower is older. */
  day: number;
  /** [cargo m³, gross kg] per vault. */
  vaults: [number, number][];
  containerId?: string;
  quarantine?: boolean;
}

/** A small depot of stored jobs and one open container "BOX" (8 positions, 56 m³, 26,500 kg unless overridden). */
function world(specs: JobSpec[], box: { positions?: number; nominalM3?: number; maxPayloadKg?: number } = {}): DepotState {
  const base = seed.containers.find((c) => c.id === "GRXU-401")!;
  return {
    ...seed,
    jobs: specs.map((s) => ({
      ...seed.jobs[0],
      ref: s.ref,
      status: s.containerId ? "allocated" : "in-warehouse",
      receivedAt: Date.UTC(2026, 8, s.day),
      containerId: s.containerId ?? null,
      vaultCount: s.vaults.length,
    })),
    vaults: specs.flatMap((s, j) =>
      s.vaults.map(([cargoM3, grossKg], i) => ({
        id: `${s.ref}-V${i + 1}`,
        jobRef: s.ref,
        location: { kind: "slot" as const, slotId: s.quarantine ? `Q-0${i + 1}` : `C-${String(j + 1).padStart(2, "0")}-${i + 1}` },
        cargoM3,
        grossKg,
      })),
    ),
    containers: [
      { ...base, id: "BOX", ...box },
      { ...base, id: "OTHER" },
    ],
  };
}

/** Jobs allocated to "BOX", oldest first. */
const allocated = (state: DepotState) =>
  state.jobs
    .filter((j) => j.containerId === "BOX")
    .sort((a, b) => a.receivedAt! - b.receivedAt!)
    .map((j) => j.ref);
