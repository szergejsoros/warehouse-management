import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { inboundAtDock, inspectVault, rackOccupancy, storedVaults, vaultLegend } from "./warehouse";

const seed = generateSeed();

describe("rackOccupancy on the seed scenario", () => {
  const rows = rackOccupancy(seed);

  it("lists racks A–J and then the quarantine bays, each with its capacity", () => {
    expect(rows.map((r) => [r.label, r.capacity])).toEqual([
      ["A", 39],
      ["B", 39],
      ["C", 39],
      ["D", 39],
      ["E", 39],
      ["F", 39],
      ["G", 39],
      ["H", 39],
      ["I", 39],
      ["J", 39],
      ["Quarantine", 10],
    ]);
  });

  it("shows racks A and B packed solid, one vault in quarantine, and 287 in all", () => {
    const occupied = Object.fromEntries(rows.map((r) => [r.label, r.occupied]));
    expect(occupied.A).toBe(39);
    expect(occupied.B).toBe(39);
    expect(occupied.Quarantine).toBe(1);
    expect(rows.reduce((n, r) => n + r.occupied, 0)).toBe(287);
  });
});

describe("inboundAtDock on the seed scenario", () => {
  it("lists the 2 jobs collected on Saturday, earliest first", () => {
    const jobs = inboundAtDock(seed);
    expect(jobs.map(({ surveyM3, vaultCount, collectedAt }) => ({ surveyM3, vaultCount, collectedAt }))).toEqual([
      { surveyM3: 17.6, vaultCount: 3, collectedAt: Date.UTC(2026, 9, 3, 13) },
      { surveyM3: 11.2, vaultCount: 2, collectedAt: Date.UTC(2026, 9, 3, 15, 30) },
    ]);
    expect(jobs.every((j) => j.ref.startsWith("GRX-") && j.customer.length > 0)).toBe(true);
  });
});

describe("storedVaults on the seed scenario", () => {
  const countBy = (keys: string[]) => keys.reduce<Record<string, number>>((n, k) => ({ ...n, [k]: (n[k] ?? 0) + 1 }), {});

  it("places each of the 287 stored vaults in its own slot", () => {
    const vaults = storedVaults(seed, "status");
    expect(vaults).toHaveLength(287);
    expect(new Set(vaults.map((v) => v.slotId)).size).toBe(287);
    expect(vaults.find((v) => v.id === "GRX-24001-V1")).toBeUndefined(); // sailed weeks ago
  });

  it("colours by status: allocated, quarantined, or simply stored", () => {
    const vaults = storedVaults(seed, "status");
    expect(countBy(vaults.map((v) => v.tint))).toEqual({ stored: 276, allocated: 10, quarantine: 1 });
    const damaged = seed.jobs.find((j) => j.damage)!;
    expect(vaults.find((v) => v.tint === "quarantine")).toMatchObject({ id: `${damaged.ref}-V3`, slotId: "Q-01" });
  });

  it("colours by sailing: GRXU-401's 7 vaults on the next sailing, GRXU-402's 3 on the following", () => {
    const vaults = storedVaults(seed, "sailing");
    expect(countBy(vaults.map((v) => v.tint))).toEqual({ "next-sailing": 7, "following-sailing": 3, unallocated: 277 });
    const for401 = new Set(seed.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref));
    expect(vaults.filter((v) => v.tint === "next-sailing").every((v) => for401.has(v.jobRef))).toBe(true);
  });
});

describe("storedVaults glow", () => {
  it("makes the 10 allocated vaults glow in either colour mode, and nothing else", () => {
    for (const mode of ["status", "sailing"] as const) {
      const glowing = storedVaults(seed, mode).filter((v) => v.glow);
      expect(glowing).toHaveLength(10);
      expect(glowing.every((v) => seed.jobs.find((j) => j.ref === v.jobRef)!.status === "allocated")).toBe(true);
    }
  });
});

describe("inspectVault", () => {
  it("opens the card of the job the vault belongs to, with where all its vaults are", () => {
    const damaged = seed.jobs.find((j) => j.damage)!;
    const card = inspectVault(seed, `${damaged.ref}-V3`)!;
    expect(card).toMatchObject({
      ref: damaged.ref,
      customer: damaged.customer,
      surveyM3: 16.2, // 6.0 + 5.4 + 4.8
      vaultCount: 3,
      status: "in-warehouse",
    });
    expect(card.locations.map((l) => l.vaultId)).toEqual([1, 2, 3].map((n) => `${damaged.ref}-V${n}`));
    const labels = card.locations.map((l) => l.label);
    expect(labels[2]).toBe("Q-01");
    expect(labels.slice(0, 2).every((l) => /^[A-J]-\d{2}-[1-3]$/.test(l))).toBe(true);
  });

  it("returns null for a vault that doesn't exist", () => {
    expect(inspectVault(seed, "GRX-99999-V1")).toBeNull();
  });
});

describe("storedVaults once a sail time has passed", () => {
  it("treats the following sailing as next, as the top bar does, even before the container is marked sailed", () => {
    const afterSailing = { ...seed, simTime: Date.UTC(2026, 9, 10, 14) };
    const tints = storedVaults(afterSailing, "sailing");
    const for402 = new Set(seed.jobs.filter((j) => j.containerId === "GRXU-402").map((j) => j.ref));
    expect(tints.filter((v) => v.tint === "next-sailing").every((v) => for402.has(v.jobRef))).toBe(true);
    expect(tints.filter((v) => v.tint === "next-sailing")).toHaveLength(3);
  });
});

describe("vaultLegend on the seed scenario", () => {
  it("counts vaults per status colour", () => {
    expect(vaultLegend(seed, "status")).toEqual([
      { tint: "stored", count: 276 },
      { tint: "allocated", count: 10 },
      { tint: "quarantine", count: 1 },
    ]);
  });

  it("names the container and sail date behind each sailing colour, then the unallocated rest", () => {
    expect(vaultLegend(seed, "sailing")).toEqual([
      { tint: "next-sailing", count: 7, containerId: "GRXU-401", sailsAt: Date.UTC(2026, 9, 10, 13) },
      { tint: "following-sailing", count: 3, containerId: "GRXU-402", sailsAt: Date.UTC(2026, 9, 17, 13) },
      { tint: "third-sailing", count: 0, containerId: "GRXU-403", sailsAt: Date.UTC(2026, 9, 24, 13) },
      { tint: "fourth-sailing", count: 0, containerId: "GRXU-404", sailsAt: Date.UTC(2026, 9, 31, 13) },
      { tint: "unallocated", count: 277 },
    ]);
  });
});
