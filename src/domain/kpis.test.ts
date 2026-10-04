import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { deriveKpis } from "./kpis";

describe("deriveKpis on the seed scenario", () => {
  const kpis = deriveKpis(generateSeed());

  it("reports 287 of 400 vault positions occupied", () => {
    expect(kpis.vaultsInStore).toBe(287);
    expect(kpis.vaultCapacity).toBe(400);
  });

  it("counts 14 collections this week", () => {
    expect(kpis.collectionsThisWeek).toBe(14);
  });

  it("shows GRXU-401 as the next sailing at 78% full, cut-off in 2d 6h", () => {
    expect(kpis.nextSailing?.containerId).toBe("GRXU-401");
    expect(kpis.nextSailing?.fillPct).toBeCloseTo(78, 0);
    expect(kpis.nextSailing?.cutoffInMs).toBe((2 * 24 + 6) * 60 * 60_000);
  });
});
