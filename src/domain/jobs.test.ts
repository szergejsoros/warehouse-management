import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { jobDetail, listJobs } from "./jobs";

const seed = generateSeed();

describe("jobDetail", () => {
  it("shows the damaged job's customer, addresses, volume, weight, vaults, crew, truck and notes", () => {
    const detail = jobDetail(seed, "GRX-24089")!;
    expect(detail.job).toMatchObject({
      customer: "Theo Phillips",
      collectionAddress: { street: "56 Windsor Gardens", suburb: "Chiswick", postcode: "W4 6SS" },
      deliverySuburb: "Castle Hill",
      surveyM3: 16.2,
      estWeightKg: 1880,
      damage: true,
    });
    expect(detail.job.notes[0]).toMatch(/^Dresser corner split/);
    expect(detail.vaults.map((v) => [v.id, v.cargoM3])).toEqual([
      ["GRX-24089-V1", 6.0],
      ["GRX-24089-V2", 5.4],
      ["GRX-24089-V3", 4.8],
    ]);
    expect(detail.vaults[2].location).toBe("Q-01");
    expect(detail.vaults[0].location).toMatch(/^[A-J]-\d{2}-[1-3]$/);
    expect(detail.crew).toMatchObject({ id: "A", lead: "Gary Whitfield" });
    expect(detail.crew!.members).toHaveLength(3);
    expect(detail.truck).toMatchObject({ id: "T4", reg: "GN71 RLO", kind: "18t" });
    expect(detail.container).toBeNull();
  });

  it("steps the WareTrack stepper up to the job's stage", () => {
    expect(jobDetail(seed, "GRX-24089")!.stepper.map((s) => s.state)).toEqual([
      "done", // booked
      "done", // collection scheduled
      "done", // collected
      "current", // in warehouse
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(jobDetail(seed, "GRX-24132")!.stepper[0]).toMatchObject({ stage: "booked", label: "Booked", state: "current" });
  });

  it("dates each stage the job has reached, and none it hasn't", () => {
    const at = Object.fromEntries(jobDetail(seed, "GRX-24089")!.stepper.map((s) => [s.stage, s.at]));
    expect(at).toMatchObject({
      "collection-scheduled": Date.UTC(2026, 8, 29, 11),
      collected: Date.UTC(2026, 8, 29, 16),
      "in-warehouse": Date.UTC(2026, 8, 29, 16),
      allocated: null,
      sailed: null,
    });
    expect(at.booked).toBe(seed.jobs.find((j) => j.ref === "GRX-24089")!.bookedAt);
    const sailed = seed.jobs.find((j) => j.status === "sailed")!;
    expect(jobDetail(seed, sailed.ref)!.stepper.at(-1)!.at).toBeGreaterThan(sailed.receivedAt!);
  });

  it("names the container and sailing of an allocated job", () => {
    const allocated = seed.jobs.find((j) => j.containerId === "GRXU-401")!;
    expect(jobDetail(seed, allocated.ref)!.container).toMatchObject({
      id: "GRXU-401",
      status: "open",
      sailsAt: Date.UTC(2026, 9, 10, 13),
    });
  });

  it("has no vaults, crew or truck for a job that is only booked, and is null for an unknown ref", () => {
    expect(jobDetail(seed, "GRX-24132")).toMatchObject({ vaults: [], crew: null, truck: null, container: null });
    expect(jobDetail(seed, "GRX-99999")).toBeNull();
  });
});

describe("listJobs on the seed scenario", () => {
  it("lists all 135 jobs, or only those at one lifecycle stage", () => {
    expect(listJobs(seed)).toHaveLength(135);
    expect(listJobs(seed, { status: "collected" })).toHaveLength(2);
    expect(listJobs(seed, { status: "booked" }).every((j) => j.status === "booked")).toBe(true);
    expect(listJobs(seed, { status: "booked" })).toHaveLength(4);
  });

  it("counts whole days in store for jobs in the racks, and none for the rest", () => {
    const rows = listJobs(seed);
    expect(rows.find((j) => j.ref === "GRX-24089")!.daysInStore).toBe(5); // received Tue 29 Sep 16:00
    expect(rows.filter((j) => j.daysInStore !== null)).toHaveLength(98); // 95 in warehouse + 3 allocated
  });

  it("sorts by days in store, longest first, with jobs not in store last", () => {
    const rows = listJobs(seed, { sort: { key: "daysInStore", dir: "desc" } });
    expect(rows[0]).toMatchObject({ daysInStore: 41, status: "in-warehouse" }); // the long-storage job
    expect(rows.at(-1)!.daysInStore).toBeNull();
    const days = rows.map((j) => j.daysInStore).filter((d) => d !== null);
    expect(days).toEqual([...days].sort((a, b) => b - a));
  });

  it("sorts by lifecycle stage rather than alphabetically", () => {
    const stages = [...new Set(listJobs(seed, { sort: { key: "status", dir: "asc" } }).map((j) => j.status))];
    expect(stages).toEqual(["booked", "collection-scheduled", "collected", "in-warehouse", "allocated", "sailed"]);
  });

  it("sorts by volume either way, and by ref by default", () => {
    const up = listJobs(seed, { sort: { key: "surveyM3", dir: "asc" } }).map((j) => j.surveyM3);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(listJobs(seed, { sort: { key: "surveyM3", dir: "desc" } })[0].surveyM3).toBe(up.at(-1));
    expect(listJobs(seed).slice(0, 2).map((j) => j.ref)).toEqual(["GRX-24001", "GRX-24002"]);
  });
});
