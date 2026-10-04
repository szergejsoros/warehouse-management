import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { loadAndSeal } from "@/domain/consolidation";
import { trucksToday } from "@/domain/fleet";
import { onTheWater } from "@/domain/sea";
import { advance } from "@/domain/sim";
import { selectionInfo } from "./selection";

const seed = generateSeed();

describe("selectionInfo", () => {
  it("tells a ship's vessel, voyage, destination and ETA at Sydney", () => {
    const voyage = onTheWater(seed)[0];
    const info = selectionInfo(seed, { kind: "ship", containerId: voyage.containerId })!;
    expect(info.title).toBe(`${voyage.vessel} · ${voyage.voyage}`);
    expect(info.subtitle).toBe(`${voyage.containerId} → Sydney, Australia`);
    expect(info.rows[0][0]).toBe("ETA Sydney");
    expect(info.rows.map(([label]) => label)).toEqual(["ETA Sydney", "Arrives in", "Sailed"]);
  });

  it("drops a ship once it has arrived", () => {
    const voyage = onTheWater(seed)[0];
    const later = advance(seed, Math.ceil((voyage.etaAt - seed.simTime) / 60_000) + 1).state;
    expect(selectionInfo(later, { kind: "ship", containerId: voyage.containerId })).toBeNull();
  });

  it("tells a bay container's sailing, fill, weight and cut-off", () => {
    const info = selectionInfo(seed, { kind: "container", containerId: "GRXU-401" })!;
    expect(info.title).toBe("GRXU-401");
    expect(info.subtitle).toMatch(/sails Sat 10 Oct$/);
    expect(info.rows).toEqual([
      ["Fill", "78% · 7/8 positions"],
      ["Weight", expect.stringMatching(/ \/ 26,500 kg$/)],
      ["Cut-off in", "2d 6h"],
    ]);
  });

  it("shows a sealed container's status instead of its cut-off, and drops one that has sailed", () => {
    const sealed = loadAndSeal(seed, "GRXU-401");
    expect(selectionInfo(sealed, { kind: "container", containerId: "GRXU-401" })!.rows[2]).toEqual(["Status", "Loaded"]);
    expect(selectionInfo(seed, { kind: "container", containerId: "GRXU-411" })).toBeNull();
  });

  it("tells a truck's registration, where it is and the job it's on", () => {
    const busy = trucksToday(seed).find((t) => t.runs.length > 0)!;
    const info = selectionInfo(seed, { kind: "truck", truckId: busy.id })!;
    expect(info.title).toBe(`${busy.id} · ${busy.reg}`);
    expect(info.rows[0]).toEqual(["Status", "In the yard"]);

    const out = advance(seed, (busy.runs[0].start - seed.simTime) / 60_000 + 120).state;
    const away = selectionInfo(out, { kind: "truck", truckId: busy.id })!;
    expect(away.rows[0][1]).toMatch(/^Out · back /);
    expect(away.rows[1]).toEqual(["Job", `${busy.runs[0].customer} · ${busy.runs[0].suburb}`]);
  });

  it("tells whether the forklift is idle or loading a container", () => {
    expect(selectionInfo(seed, { kind: "forklift" })!.rows).toEqual([["Status", "Idle"]]);
    const sealed = loadAndSeal(seed, "GRXU-401");
    expect(selectionInfo(sealed, { kind: "forklift" }, "GRXU-401")!.rows).toEqual([
      ["Status", "Loading GRXU-401"],
      ["Load", "7 vaults"],
    ]);
  });
});
