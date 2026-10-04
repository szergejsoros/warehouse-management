import { describe, expect, it } from "vitest";
import { fillStats } from "@/domain/consolidation";
import { DAY } from "@/domain/time";
import { generateSeed } from "./seed";

describe("generateSeed", () => {
  it("produces identical state on every run", () => {
    expect(generateSeed()).toEqual(generateSeed());
  });

  const seed = generateSeed();
  const jobsWithStatus = (...statuses: string[]) => seed.jobs.filter((j) => statuses.includes(j.status));

  it("has about 95 jobs in store averaging about 3 vaults each", () => {
    const inStore = jobsWithStatus("in-warehouse", "allocated");
    expect(inStore.length).toBeGreaterThanOrEqual(90);
    expect(inStore.length).toBeLessThanOrEqual(100);
    expect(inStore.reduce((n, j) => n + j.vaultCount, 0)).toBe(287);
  });

  it("double-books exactly one truck among this week's collections", () => {
    const scheduled = jobsWithStatus("collection-scheduled").map((j) => j.collection!);
    const clashes = scheduled.flatMap((a, i) =>
      scheduled
        .slice(i + 1)
        .filter((b) => a.truckId === b.truckId && a.start < b.end && b.start < a.end)
        .map(() => a.truckId),
    );
    expect(clashes).toEqual(["T3"]);
  });

  it("leaves a few booked jobs unscheduled for the crew board tray", () => {
    const booked = jobsWithStatus("booked");
    expect(booked.length).toBeGreaterThanOrEqual(3);
    expect(booked.every((j) => j.collection === null)).toBe(true);
  });

  it("has 2 collected jobs waiting at the dock, with no vaults in store yet", () => {
    const atDock = jobsWithStatus("collected");
    expect(atDock).toHaveLength(2);
    expect(seed.vaults.filter((v) => atDock.some((j) => j.ref === v.jobRef))).toEqual([]);
  });

  it("has GRXU-402 on the following sailing at 31% full, cut-off Wed 14 Oct 13:00", () => {
    const grxu402 = seed.containers.find((c) => c.id === "GRXU-402")!;
    const sailing = seed.sailings.find((s) => s.id === grxu402.sailingId)!;
    expect(fillStats(seed, "GRXU-402").fillPct).toBeCloseTo(31, 0);
    expect(sailing.cutoffAt).toBe(Date.UTC(2026, 9, 14, 13, 0));
  });

  it("has about 6 sailed containers spread along the route, each within its limits", () => {
    const atSea = seed.containers.filter((c) => c.status === "sailed");
    expect(atSea.length).toBeGreaterThanOrEqual(5);
    expect(atSea.length).toBeLessThanOrEqual(7);
    const progress = atSea.map((c) => {
      const s = seed.sailings.find((s) => s.id === c.sailingId)!;
      return (seed.simTime - s.sailsAt) / (s.etaAt - s.sailsAt);
    });
    expect(Math.min(...progress)).toBeGreaterThan(0);
    expect(Math.max(...progress)).toBeLessThan(1);
    expect(new Set(atSea.map((c) => c.sailingId)).size).toBe(atSea.length);
    for (const c of atSea) {
      const stats = fillStats(seed, c.id);
      expect(stats.positionsUsed).toBeLessThanOrEqual(c.positions);
      expect(stats.grossKg).toBeLessThanOrEqual(c.maxPayloadKg);
      expect(stats.positionsUsed).toBeGreaterThan(0);
    }
    const sailedJobs = jobsWithStatus("sailed");
    expect(sailedJobs.every((j) => atSea.some((c) => c.id === j.containerId))).toBe(true);
  });

  it("has exactly one unallocated job stored for over 30 days, all through the demo week", () => {
    const thirtyDaysBeforeWeekEnd = seed.simTime + 7 * DAY - 30 * DAY;
    const longStored = jobsWithStatus("in-warehouse").filter((j) => j.receivedAt! < thirtyDaysBeforeWeekEnd);
    expect(longStored).toHaveLength(1);
  });

  it("numbers every container GRXU-4xx", () => {
    expect(seed.containers.map((c) => c.id).filter((id) => !/^GRXU-4\d\d$/.test(id))).toEqual([]);
  });

  it("lets one more ready job take GRXU-401 to at least 90% within its limits", () => {
    const grxu401 = seed.containers.find((c) => c.id === "GRXU-401")!;
    const loaded = fillStats(seed, "GRXU-401");
    const fits = jobsWithStatus("in-warehouse").filter((job) => {
      const vaults = seed.vaults.filter((v) => v.jobRef === job.ref);
      const cargo = loaded.cargoM3 + vaults.reduce((n, v) => n + v.cargoM3, 0);
      return (
        loaded.positionsUsed + vaults.length <= grxu401.positions &&
        loaded.grossKg + vaults.reduce((n, v) => n + v.grossKg, 0) <= grxu401.maxPayloadKg &&
        cargo / grxu401.nominalM3 >= 0.9
      );
    });
    expect(fits.length).toBeGreaterThanOrEqual(1);
  });

  it("has exactly one damage note, with the damaged vault in quarantine", () => {
    const damaged = seed.jobs.filter((j) => j.damage);
    expect(damaged).toHaveLength(1);
    expect(damaged[0].notes.length).toBeGreaterThan(0);
    const quarantined = seed.vaults.filter((v) => v.location.kind === "slot" && v.location.slotId.startsWith("Q-"));
    expect(quarantined.map((v) => v.jobRef)).toEqual([damaged[0].ref]);
  });

  it("starts the sim clock at Mon 5 Oct 2026 07:00", () => {
    expect(seed.simTime).toBe(Date.UTC(2026, 9, 5, 7, 0));
  });

  it("never puts two vaults in the same slot", () => {
    const slotIds = seed.vaults.flatMap((v) => (v.location.kind === "slot" ? [v.location.slotId] : []));
    expect(new Set(slotIds).size).toBe(slotIds.length);
  });
});
