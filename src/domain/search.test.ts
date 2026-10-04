import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { searchDepot } from "./search";

const seed = generateSeed();

describe("searchDepot on the seed scenario", () => {
  it("finds a customer by part of their name, case-insensitively, and points at their vaults in the racks", () => {
    const [hit] = searchDepot(seed, "phillips");
    expect(hit).toMatchObject({ kind: "customer", title: "Theo Phillips", subtitle: expect.stringContaining("GRX-24089") });
    expect(hit.target).toMatchObject({ kind: "vaults", jobRef: "GRX-24089", vaultId: "GRX-24089-V1" });
    if (hit.target.kind !== "vaults") throw new Error("expected a vaults target");
    expect(hit.target.slotIds).toHaveLength(3);
    expect(hit.target.slotIds[2]).toBe("Q-01");
  });

  it("finds a container by ref and points at its spot in the container bay", () => {
    expect(searchDepot(seed, "GRXU-401")).toEqual([
      expect.objectContaining({ kind: "container", title: "GRXU-401", target: { kind: "container", containerId: "GRXU-401", spot: 0 } }),
    ]);
    expect(searchDepot(seed, "grxu-402")[0].target).toEqual({ kind: "container", containerId: "GRXU-402", spot: 1 });
  });

  it("opens the detail of a job with nothing in the racks yet", () => {
    expect(searchDepot(seed, "Matthew Lewis")[0].target).toEqual({ kind: "job", jobRef: "GRX-24132" }); // booked
    const atDock = seed.jobs.find((j) => j.status === "collected")!;
    expect(searchDepot(seed, atDock.customer)[0].target).toEqual({ kind: "job", jobRef: atDock.ref });
  });

  it("follows a job's goods into a loaded container, and out to sea once sailed", () => {
    const sailed = seed.jobs.find((j) => j.status === "sailed")!;
    expect(searchDepot(seed, sailed.customer)[0].target).toEqual({ kind: "sea" });

    const job = seed.jobs.find((j) => j.containerId === "GRXU-402")!;
    let position = 1;
    const loaded = {
      ...seed,
      jobs: seed.jobs.map((j) => (j === job ? { ...j, status: "loaded" as const } : j)),
      vaults: seed.vaults.map((v) =>
        v.jobRef === job.ref ? { ...v, location: { kind: "container" as const, containerId: "GRXU-402", position: position++ } } : v,
      ),
    };
    expect(searchDepot(loaded, job.customer)[0].target).toEqual({ kind: "container", containerId: "GRXU-402", spot: 1 });
  });

  it("finds a job by ref, without also listing each of its vaults", () => {
    const hits = searchDepot(seed, "grx-24089");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ kind: "job", title: "GRX-24089", subtitle: "Theo Phillips", target: { kind: "vaults" } });
  });

  it("finds a single vault by id or by the slot it stands in, and inspects that vault", () => {
    expect(searchDepot(seed, "GRX-24089-V2")).toEqual([
      expect.objectContaining({ kind: "vault", title: "GRX-24089-V2", target: expect.objectContaining({ vaultId: "GRX-24089-V2" }) }),
    ]);
    expect(searchDepot(seed, "Q-01")).toEqual([
      expect.objectContaining({ kind: "vault", title: "GRX-24089-V3", subtitle: expect.stringContaining("Q-01") }),
    ]);
  });

  it("returns nothing for a blank query, and at most 8 results", () => {
    expect(searchDepot(seed, "  ")).toEqual([]);
    expect(searchDepot(seed, "GRX-2")).toHaveLength(8);
  });

  it("sends a container that has already sailed to sea tracking", () => {
    expect(searchDepot(seed, "GRXU-413")[0]).toMatchObject({ kind: "container", target: { kind: "sea" } });
  });
});
