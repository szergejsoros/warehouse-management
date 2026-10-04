import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { onTheWater, routePosition, ROUTE_PORTS, trackedShips } from "./sea";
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

describe("trackedShips", () => {
  it("follows the 3 latest sailings, nearest arrival first", () => {
    expect(trackedShips(seed).map((s) => s.containerId)).toEqual(["GRXU-414", "GRXU-415", "GRXU-416"]);
  });

  it("follows every ship when fewer are at sea", () => {
    const [first] = seed.containers.filter((c) => c.status === "sailed");
    const one = { ...seed, containers: [first] };
    expect(trackedShips(one).map((s) => s.containerId)).toEqual([first.id]);
  });
});

describe("routePosition", () => {
  const port = (name: string) => ROUTE_PORTS.find((p) => p.name === name)!;

  it("starts at London Gateway and ends in Sydney", () => {
    expect(routePosition(0)).toEqual(port("London Gateway").at);
    expect(routePosition(1)).toEqual(port("Sydney").at);
    expect(routePosition(-0.2)).toEqual(routePosition(0));
    expect(routePosition(1.3)).toEqual(routePosition(1));
  });

  it("goes by Suez about a third of the way", () => {
    const suez = port("Suez");
    expect(suez.progress).toBeGreaterThan(0.25);
    expect(suez.progress).toBeLessThan(0.4);
    expect(routePosition(suez.progress)).toEqual(suez.at);
  });
});

describe("where the seed's ships are", () => {
  const at = (id: string, state = seed) => onTheWater(state).find((v) => v.containerId === id)!.position;

  it("has the newest sailing still off Europe and the oldest past India, nearing Australia", () => {
    const [lon416, lat416] = at("GRXU-416");
    expect(lon416).toBeLessThan(0); // Bay of Biscay, 1d 18h out
    expect(lat416).toBeGreaterThan(40);
    const [lon411, lat411] = at("GRXU-411");
    expect(lon411).toBeGreaterThan(90); // 36 days into 45
    expect(lat411).toBeLessThan(0);
  });

  it("moves the ships on as sim time passes", () => {
    const later = { ...seed, simTime: seed.simTime + 5 * DAY };
    const [lonNow] = at("GRXU-414");
    const [lonLater] = at("GRXU-414", later);
    expect(lonLater).toBeGreaterThan(lonNow);
  });
});
