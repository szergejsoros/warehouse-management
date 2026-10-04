import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { deriveAlerts, locateAlert } from "./alerts";
import { DAY, HOUR, MINUTE } from "./time";
import type { DepotState, Job } from "./types";

const seed = generateSeed();

const withJob = (state: DepotState, ref: string, change: Partial<Job>): DepotState => ({
  ...state,
  jobs: state.jobs.map((j) => (j.ref === ref ? { ...j, ...change } : j)),
});

const ofType = (state: DepotState, type: string) => deriveAlerts(state).filter((a) => a.type === type);

describe("cut-off approaching alerts", () => {
  const cutoff = seed.sailings.find((s) => s.id === seed.containers.find((c) => c.id === "GRXU-401")!.sailingId)!.cutoffAt;
  const at = (simTime: number): DepotState => ({ ...seed, simTime });
  const forGrxu401 = (state: DepotState) =>
    ofType(state, "cutoff-approaching").filter((a) => a.target.id === "GRXU-401");

  it("flags GRXU-401 (78% full) from 48 h before its cut-off", () => {
    expect(seed.simTime).toBe(cutoff - 54 * HOUR);
    expect(forGrxu401(seed)).toEqual([]);
    expect(ofType(at(cutoff - 48 * HOUR), "cutoff-approaching")).toEqual([
      {
        id: "cutoff-approaching:GRXU-401",
        type: "cutoff-approaching",
        severity: "warning",
        target: { kind: "container", id: "GRXU-401" },
        createdAt: cutoff - 48 * HOUR,
      },
    ]);
    expect(forGrxu401(at(cutoff - 48 * HOUR - MINUTE))).toEqual([]);
  });

  it("clears once the cut-off has passed", () => {
    expect(forGrxu401(at(cutoff - MINUTE))).toHaveLength(1);
    expect(forGrxu401(at(cutoff))).toEqual([]);
  });

  it("flags a container just under 85% full, but not one just over", () => {
    // Allocates one more single-vault job to GRXU-401, with a vault of `extraM3`.
    const topUp = (extraM3: number): DepotState => {
      const job = seed.jobs.find((j) => j.status === "in-warehouse" && j.vaultCount === 1 && !j.damage)!;
      const state = withJob(at(cutoff - 24 * HOUR), job.ref, { status: "allocated", containerId: "GRXU-401" });
      return { ...state, vaults: state.vaults.map((v) => (v.jobRef === job.ref ? { ...v, cargoM3: extraM3 } : v)) };
    };
    // 85% of 56 m³ is 47.6 m³; the seed allocates 43.7 m³ to GRXU-401.
    expect(forGrxu401(topUp(3.85))).toHaveLength(1); // 84.9%
    expect(forGrxu401(topUp(3.95))).toEqual([]); // 85.1%
  });

  it("ignores a container that is already loaded", () => {
    const loaded = {
      ...at(cutoff - 24 * HOUR),
      containers: seed.containers.map((c) => (c.id === "GRXU-401" ? { ...c, status: "loaded" as const } : c)),
    };
    expect(forGrxu401(loaded)).toEqual([]);
  });
});

describe("long-storage alerts", () => {
  const job = seed.jobs.find((j) => j.status === "in-warehouse" && !j.damage)!;
  const storedFor = (ms: number) => withJob(seed, job.ref, { receivedAt: seed.simTime - ms });
  const forJob = (state: DepotState) => ofType(state, "long-storage").filter((a) => a.target.id === job.ref);

  it("flags the seed's one job stored over 30 days and not allocated", () => {
    const [alert, ...rest] = ofType(seed, "long-storage");
    expect(rest).toEqual([]);
    const longStored = seed.jobs.find((j) => j.ref === alert.target.id)!;
    expect(longStored.status).toBe("in-warehouse");
    expect(alert).toEqual({
      id: `long-storage:${longStored.ref}`,
      type: "long-storage",
      severity: "warning",
      target: { kind: "job", id: longStored.ref },
      createdAt: longStored.receivedAt! + 30 * DAY,
    });
  });

  it("starts just after 30 days in store", () => {
    expect(forJob(storedFor(30 * DAY))).toEqual([]);
    expect(forJob(storedFor(30 * DAY + MINUTE))).toHaveLength(1);
  });

  it("clears once the job is allocated to a container", () => {
    const allocated = withJob(storedFor(40 * DAY), job.ref, { status: "allocated", containerId: "GRXU-402" });
    expect(forJob(allocated)).toEqual([]);
  });
});

describe("damage alerts", () => {
  const damaged = seed.jobs.find((j) => j.damage)!;

  it("flags the job whose damage was noted at receiving, as critical from when it was received", () => {
    expect(ofType(seed, "damage")).toEqual([
      {
        id: `damage:${damaged.ref}`,
        type: "damage",
        severity: "critical",
        target: { kind: "job", id: damaged.ref },
        createdAt: damaged.receivedAt,
      },
    ]);
  });

  it("stays while the goods are in the depot, and clears once they have sailed", () => {
    expect(ofType(withJob(seed, damaged.ref, { status: "allocated" }), "damage")).toHaveLength(1);
    expect(ofType(withJob(seed, damaged.ref, { status: "loaded" }), "damage")).toHaveLength(1);
    expect(ofType(withJob(seed, damaged.ref, { status: "sailed" }), "damage")).toEqual([]);
  });
});

describe("deriveAlerts ordering", () => {
  it("lists critical alerts first, then the most recent", () => {
    const grxu401 = seed.containers.find((c) => c.id === "GRXU-401")!;
    const cutoff = seed.sailings.find((s) => s.id === grxu401.sailingId)!.cutoffAt;
    const alerts = deriveAlerts({ ...seed, simTime: cutoff - 24 * HOUR });
    // The seed's double-booked T3 is critical and raised now, so it leads.
    expect(alerts.map((a) => a.type)).toEqual(["scheduling-conflict", "damage", "cutoff-approaching", "long-storage"]);
  });
});

describe("locateAlert", () => {
  const [damage] = ofType(seed, "damage");

  it("points a job's alert at its vaults in the racks", () => {
    const target = locateAlert(seed, damage);
    expect(target).toMatchObject({ kind: "vaults", jobRef: damage.target.id });
  });

  it("points a container's alert at its spot in the container bay", () => {
    const alert = { ...damage, type: "cutoff-approaching" as const, target: { kind: "container" as const, id: "GRXU-401" } };
    expect(locateAlert(seed, alert)).toEqual({ kind: "container", containerId: "GRXU-401", spot: 0 });
  });
});
