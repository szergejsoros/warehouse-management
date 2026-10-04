import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { containerPositions } from "./consolidation";

const seed = generateSeed();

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
