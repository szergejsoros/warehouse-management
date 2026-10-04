import { describe, expect, it } from "vitest";
import { formatCountdown, formatNumber, formatSimDate, formatSimDay, formatSimTime } from "./format";

describe("formatCountdown", () => {
  const MIN = 60_000;
  it.each([
    [(2 * 24 + 6) * 60 * MIN, "2d 6h"],
    [(3 * 60 + 20) * MIN, "3h 20m"],
    [45 * MIN, "45m"],
    [0, "passed"],
    [-5 * MIN, "passed"],
  ])("formats %d ms as %s", (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });
});

describe("sim clock readout", () => {
  it("shows the seed start as Mon 5 Oct, 07:00 regardless of the machine's time zone", () => {
    const start = Date.UTC(2026, 9, 5, 7, 0);
    expect(formatSimDay(start)).toBe("Mon 5 Oct");
    expect(formatSimTime(start)).toBe("07:00");
  });
});

describe("card formatting", () => {
  it("shows a short date and grouped numbers", () => {
    expect(formatSimDate(Date.UTC(2026, 9, 5, 7, 0))).toBe("5 Oct");
    expect(formatNumber(26_500)).toBe("26,500");
    expect(formatNumber(43.70000001)).toBe("43.7");
  });
});
