import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { onTheWater } from "./sea";
import { DAY, HOUR } from "./time";

const seed = generateSeed();

describe("onTheWater on the seed scenario", () => {
  it("lists the 6 sailed containers, nearest arrival first", () => {
    expect(onTheWater(seed).map((s) => s.containerId)).toEqual([
      "GRXU-411",
      "GRXU-412",
      "GRXU-413",
      "GRXU-414",
      "GRXU-415",
      "GRXU-416",
    ]);
  });

  it("gives each voyage's progress from sailing to ETA", () => {
    const [oldest, , , , , newest] = onTheWater(seed);
    // GRXU-411 sailed Sat 29 Aug 13:00: 36 days 18 hours into a 45-day transit.
    expect(oldest.progress).toBeCloseTo((36 * DAY + 18 * HOUR) / (45 * DAY), 6);
    // GRXU-416 sailed Sat 3 Oct 13:00: 1 day 18 hours in.
    expect(newest.progress).toBeCloseTo((1 * DAY + 18 * HOUR) / (45 * DAY), 6);
    expect(newest.etaAt).toBe(Date.UTC(2026, 10, 17, 13));
  });

  it("drops a container once it has arrived", () => {
    const later = { ...seed, simTime: Date.UTC(2026, 9, 14) };
    expect(onTheWater(later).map((s) => s.containerId)).not.toContain("GRXU-411");
  });
});
