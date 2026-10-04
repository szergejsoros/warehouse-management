import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
import { deriveAlerts } from "@/domain/alerts";
import { deriveKpis, upcomingContainers } from "@/domain/kpis";
import { nearestFreeSlots } from "@/domain/receiving";
import { searchDepot } from "@/domain/search";
import { onTheWater } from "@/domain/sea";
import { HOUR } from "@/domain/time";
import { createDepotStore, STORAGE_KEY } from "./depot-store";
import { createSafeStorage } from "./safe-storage";

/** A stand-in for window.localStorage. */
function fakeLocalStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, String(v)),
    removeItem: (k) => void items.delete(k),
    clear: () => items.clear(),
  };
}

/** Opens the app over `local`, as a page load does. */
async function openApp(local: Storage) {
  const store = createDepotStore(createSafeStorage(() => local));
  await store.persist.rehydrate();
  return store;
}

const advanceClock = (store: ReturnType<typeof createDepotStore>) =>
  store.setState((s) => ({ depot: { ...s.depot, simTime: s.depot.simTime + HOUR } }));

describe("depot store", () => {
  it("starts from the seed scenario", async () => {
    const store = await openApp(fakeLocalStorage());
    expect(store.getState().depot).toEqual(generateSeed());
  });

  it("saves the depot under a versioned localStorage key", async () => {
    const local = fakeLocalStorage();
    const store = await openApp(local);
    advanceClock(store);
    expect(STORAGE_KEY).toMatch(/v\d+$/);
    expect(JSON.parse(local.getItem(STORAGE_KEY)!).state.depot.simTime).toBe(generateSeed().simTime + HOUR);
  });

  it("keeps state across a refresh", async () => {
    const local = fakeLocalStorage();
    advanceClock(await openApp(local));
    const reopened = await openApp(local);
    expect(reopened.getState().depot.simTime).toBe(generateSeed().simTime + HOUR);
  });

  it("re-seeds on Reset demo, and the reset survives a refresh", async () => {
    const local = fakeLocalStorage();
    const store = await openApp(local);
    advanceClock(store);
    store.getState().resetDemo();
    expect(store.getState().depot).toEqual(generateSeed());
    expect((await openApp(local)).getState().depot).toEqual(generateSeed());
  });

  it("does not persist UI state such as the active camera preset", async () => {
    const local = fakeLocalStorage();
    const store = await openApp(local);
    store.getState().setPreset("warehouse");
    expect(store.getState().ui.activePreset).toBe("warehouse");
    expect((await openApp(local)).getState().ui.activePreset).toBe("overview");
  });
});

describe("warehouse view", () => {
  it("opens with nothing selected and vaults coloured by status", async () => {
    const store = await openApp(fakeLocalStorage());
    expect(store.getState().ui).toMatchObject({ selectedVaultId: null, vaultColourMode: "status" });
  });

  it("moves to the Warehouse view when a vault is clicked from another view", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().openPanel("jobs");
    store.getState().selectVault("GRX-24050-V1");
    expect(store.getState().ui).toMatchObject({ activePreset: "warehouse", panel: null, selectedVaultId: "GRX-24050-V1" });
  });

  it("selects a clicked vault and clears it again", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().selectVault("GRX-24050-V1");
    expect(store.getState().ui.selectedVaultId).toBe("GRX-24050-V1");
    store.getState().selectVault(null);
    expect(store.getState().ui.selectedVaultId).toBeNull();
  });

  it("toggles the vault colour mode", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().setVaultColourMode("sailing");
    expect(store.getState().ui.vaultColourMode).toBe("sailing");
  });

  it("keeps the colour mode but closes the job card when the camera leaves the warehouse", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().setPreset("warehouse");
    store.getState().selectVault("GRX-24050-V1");
    store.getState().setVaultColourMode("sailing");
    store.getState().setPreset("overview");
    expect(store.getState().ui).toMatchObject({ activePreset: "overview", selectedVaultId: null, vaultColourMode: "sailing" });
  });

  it("drops the selection on Reset demo", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().selectVault("GRX-24050-V1");
    store.getState().resetDemo();
    expect(store.getState().ui.selectedVaultId).toBeNull();
  });
});

describe("panels", () => {
  it("opens the Jobs panel over the current camera view, and closing it goes back to that view", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().setPreset("yard");
    store.getState().openPanel("jobs");
    expect(store.getState().ui).toMatchObject({ activePreset: "yard", panel: "jobs" });
    store.getState().closePanel();
    expect(store.getState().ui).toMatchObject({ activePreset: "yard", panel: null });
  });

  it("closes the panel when a camera preset is picked", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().openPanel("crews");
    store.getState().setPreset("sea");
    expect(store.getState().ui).toMatchObject({ activePreset: "sea", panel: null });
  });

  it("opens a job's detail in the Jobs panel, goes back to the list, and reopens on the list", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().openJob("GRX-24089");
    expect(store.getState().ui).toMatchObject({ panel: "jobs", openJobRef: "GRX-24089" });
    store.getState().openJob(null);
    expect(store.getState().ui).toMatchObject({ panel: "jobs", openJobRef: null });
    store.getState().openJob("GRX-24089");
    store.getState().closePanel();
    store.getState().openPanel("jobs");
    expect(store.getState().ui.openJobRef).toBeNull();
  });

  it("keeps the clicked vault's card open behind the job detail it links to", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().setPreset("warehouse");
    store.getState().selectVault("GRX-24089-V1");
    store.getState().openJob("GRX-24089");
    store.getState().closePanel();
    expect(store.getState().ui).toMatchObject({ activePreset: "warehouse", selectedVaultId: "GRX-24089-V1" });
  });
});

describe("going to a search result", () => {
  const pick = (store: ReturnType<typeof createDepotStore>, query: string) =>
    store.getState().goTo(searchDepot(store.getState().depot, query)[0].target);

  it("flies to a customer's vaults in the warehouse, closing any panel, and inspects their first vault", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().openPanel("jobs");
    pick(store, "Theo Phillips");
    const { ui } = store.getState();
    expect(ui).toMatchObject({ activePreset: "warehouse", panel: null, selectedVaultId: "GRX-24089-V1" });
    expect(ui.flyTo?.target).toMatchObject({ kind: "vaults", jobRef: "GRX-24089" });
  });

  it("flies to a container in the bay under the Load Planner", async () => {
    const store = await openApp(fakeLocalStorage());
    pick(store, "GRXU-402");
    expect(store.getState().ui).toMatchObject({
      activePreset: "load-planner",
      flyTo: { target: { kind: "container", containerId: "GRXU-402", spot: 1 } },
    });
  });

  it("flies again when the same result is picked twice", async () => {
    const store = await openApp(fakeLocalStorage());
    pick(store, "GRXU-401");
    const first = store.getState().ui.flyTo!;
    pick(store, "GRXU-401");
    expect(store.getState().ui.flyTo).not.toBe(first);
  });

  it("shows sea tracking for a sailed container, and the job detail for a job with nothing in the depot", async () => {
    const store = await openApp(fakeLocalStorage());
    pick(store, "GRXU-413");
    expect(store.getState().ui).toMatchObject({ activePreset: "sea", flyTo: null });
    pick(store, "GRX-24132");
    expect(store.getState().ui).toMatchObject({ panel: "jobs", openJobRef: "GRX-24132" });
  });

  it("stays on the search result when one of the highlighted vaults is then clicked", async () => {
    const store = await openApp(fakeLocalStorage());
    pick(store, "Theo Phillips");
    const flyTo = store.getState().ui.flyTo;
    store.getState().selectVault("GRX-24089-V3");
    expect(store.getState().ui).toMatchObject({ activePreset: "warehouse", selectedVaultId: "GRX-24089-V3" });
    expect(store.getState().ui.flyTo).toBe(flyTo);
  });

  it("stops following the search result once a camera preset is picked", async () => {
    const store = await openApp(fakeLocalStorage());
    pick(store, "GRXU-401");
    store.getState().setPreset("overview");
    expect(store.getState().ui.flyTo).toBeNull();
  });
});

describe("sim clock", () => {
  it("moves sim time forward and hands back the events it passed", async () => {
    const store = await openApp(fakeLocalStorage());
    const events = store.getState().advanceClock(60);
    expect(store.getState().depot.simTime).toBe(Date.UTC(2026, 9, 5, 8, 0));
    expect(events.map((e) => e.type)).toEqual(["collection-start", "collection-start"]);
  });

  it("jumps 24 hours on +1 day", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().skipDay();
    expect(store.getState().depot.simTime).toBe(Date.UTC(2026, 9, 6, 7, 0));
  });

  it("brings Monday's collections in on +1 day: their jobs wait at the dock, as after playing through", async () => {
    const jumped = await openApp(fakeLocalStorage());
    jumped.getState().skipDay();
    const inbound = jumped.getState().depot.jobs.filter((j) => j.status === "collected");
    // The seed's two waiting jobs, plus T1, T3 and T4 back from Monday's runs.
    expect(inbound).toHaveLength(5);

    const played = await openApp(fakeLocalStorage());
    for (let hour = 0; hour < 24; hour++) played.getState().advanceClock(60);
    expect(played.getState().depot).toEqual(jumped.getState().depot);
  });

  it("starts paused at 1×, and play/pause and speed controls take effect", async () => {
    const store = await openApp(fakeLocalStorage());
    expect(store.getState().clock).toEqual({ playing: false, speed: 1 });
    store.getState().setSpeed(60);
    store.getState().play();
    expect(store.getState().clock).toEqual({ playing: true, speed: 60 });
    store.getState().pause();
    expect(store.getState().clock.playing).toBe(false);
  });

  it("keeps sim time and speed across a refresh, but comes back paused", async () => {
    const local = fakeLocalStorage();
    const store = await openApp(local);
    store.getState().setSpeed(10);
    store.getState().play();
    store.getState().advanceClock(90);

    const reopened = await openApp(local);
    expect(reopened.getState().depot.simTime).toBe(Date.UTC(2026, 9, 5, 8, 30));
    expect(reopened.getState().clock).toEqual({ playing: false, speed: 10 });
  });

  it("restores Mon 5 Oct 07:00 on Reset demo and stops the clock", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().setSpeed(60);
    store.getState().play();
    store.getState().skipDay();
    store.getState().resetDemo();
    expect(store.getState().depot.simTime).toBe(Date.UTC(2026, 9, 5, 7, 0));
    expect(store.getState().clock).toEqual({ playing: false, speed: 1 });
  });
});

describe("storage failures", () => {
  it("runs in memory when localStorage cannot even be accessed", async () => {
    const store = await openApp(
      new Proxy({} as Storage, {
        get() {
          throw new DOMException("The operation is insecure.", "SecurityError");
        },
      }),
    );
    advanceClock(store);
    expect(store.getState().depot.simTime).toBe(generateSeed().simTime + HOUR);
  });

  it("keeps the latest state in memory when writes fail", async () => {
    const local = fakeLocalStorage();
    const safe = createSafeStorage(() => ({
      ...local,
      getItem: local.getItem,
      setItem: () => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      },
    }));
    const store = createDepotStore(safe);
    await store.persist.rehydrate();
    advanceClock(store);
    expect(JSON.parse((await safe.getItem(STORAGE_KEY)) as string).state.depot.simTime).toBe(
      generateSeed().simTime + HOUR,
    );
  });

  it("re-seeds when the saved state is corrupt", async () => {
    const local = fakeLocalStorage();
    local.setItem(STORAGE_KEY, "{not json");
    expect((await openApp(local)).getState().depot).toEqual(generateSeed());
  });
});

describe("camera zoom", () => {
  it("sets the zoom level, clamped to 0–1", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().setZoom(0.4);
    expect(store.getState().ui.zoom).toBe(0.4);
    store.getState().setZoom(1.3);
    expect(store.getState().ui.zoom).toBe(1);
    store.getState().setZoom(-0.2);
    expect(store.getState().ui.zoom).toBe(0);
  });

  it("is not saved: a refresh reopens on the preset's own framing", async () => {
    const local = fakeLocalStorage();
    (await openApp(local)).getState().setZoom(0.9);
    expect(local.getItem(STORAGE_KEY)).not.toContain("zoom");
  });
});

describe("receiving", () => {
  const seed = generateSeed();
  const dockRef = seed.jobs.find((j) => j.status === "collected")!.ref;
  const planned = nearestFreeSlots(seed, 3);
  /** Two more free slots, beyond the planned ones. */
  const [spare1, spare2] = nearestFreeSlots(seed, 5).slice(3);

  async function startReceiving() {
    const store = await openApp(fakeLocalStorage());
    store.getState().openJob(dockRef);
    store.getState().startReceiving(dockRef);
    return store;
  }

  it("opens over the Warehouse view with the survey's vaults in the nearest free slots", async () => {
    const { ui } = (await startReceiving()).getState();
    expect(ui.activePreset).toBe("warehouse");
    expect(ui.panel).toBeNull();
    expect(ui.receiving).toEqual({ plan: { jobRef: dockRef, slots: planned, note: "" }, activeVault: 0 });
  });

  it("re-assigns the active vault to a clicked empty slot, then moves on to the next vault", async () => {
    const store = await startReceiving();
    expect(store.getState().pickReceivingSlot(spare1)).toBe(true);
    expect(store.getState().ui.receiving).toMatchObject({ plan: { slots: [spare1, ...planned.slice(1)] }, activeVault: 1 });
    store.getState().selectReceivingVault(2);
    store.getState().pickReceivingSlot(spare2);
    expect(store.getState().ui.receiving?.plan.slots).toEqual([spare1, planned[1], spare2]);
  });

  it("won't pick an occupied slot", async () => {
    const store = await startReceiving();
    const before = store.getState().ui.receiving;
    expect(store.getState().pickReceivingSlot("A-01-1")).toBe(false);
    expect(store.getState().ui.receiving).toBe(before);
  });

  it("edits the vault count and the damage note, and quarantines a vault", async () => {
    const store = await startReceiving();
    store.getState().setReceivingCount(4);
    expect(store.getState().ui.receiving?.plan.slots).toHaveLength(4);
    expect(store.getState().setReceivingQuarantine(3, true)).toBe(false);
    store.getState().setReceivingNote("Glass top cracked.");
    expect(store.getState().setReceivingQuarantine(3, true)).toBe(true);
    expect(store.getState().ui.receiving?.plan.slots[3]).toMatch(/^Q-/);
  });

  it("on confirm, receives the job, sends its vaults in from the dock and closes the flow", async () => {
    const store = await startReceiving();
    store.getState().setReceivingNote("Glass top cracked.");
    expect(store.getState().confirmReceiving()).toBe(true);
    const { depot, ui } = store.getState();
    expect(depot.jobs.find((j) => j.ref === dockRef)!.status).toBe("in-warehouse");
    expect(deriveKpis(depot).vaultsInStore).toBe(290);
    expect(deriveAlerts(depot).some((a) => a.id === `damage:${dockRef}`)).toBe(true);
    expect(ui.receiving).toBeNull();
    expect(ui.arrival?.vaultIds).toEqual([1, 2, 3].map((n) => `${dockRef}-V${n}`));
  });

  it("is cancelled by leaving the Warehouse view, by Cancel and by Reset demo", async () => {
    const store = await startReceiving();
    store.getState().setPreset("yard");
    expect(store.getState().ui.receiving).toBeNull();
    store.getState().startReceiving(dockRef);
    store.getState().cancelReceiving();
    expect(store.getState().ui.receiving).toBeNull();
    store.getState().startReceiving(dockRef);
    store.getState().resetDemo();
    expect(store.getState().ui.receiving).toBeNull();
  });

  it("does nothing for a job that is not waiting at the dock", async () => {
    const store = await openApp(fakeLocalStorage());
    const stored = seed.jobs.find((j) => j.status === "in-warehouse")!.ref;
    store.getState().startReceiving(stored);
    expect(store.getState().ui.receiving).toBeNull();
  });
});

describe("load planner", () => {
  const grxu401Refs = (store: ReturnType<typeof createDepotStore>) =>
    store.getState().depot.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref);

  it("plans the next sailing's container until another one is picked", async () => {
    const store = await openApp(fakeLocalStorage());
    // null: whichever container sails next.
    expect(store.getState().ui.plannerContainerId).toBeNull();
    store.getState().selectPlannerContainer("GRXU-402");
    expect(store.getState().ui.plannerContainerId).toBe("GRXU-402");
  });

  it("suggests a load on GRXU-401 that takes the top bar's fill to at least 90%", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().suggestLoad("GRXU-401");
    expect(deriveKpis(store.getState().depot).nextSailing!.fillPct).toBeGreaterThanOrEqual(90);
  });

  it("drags a job from GRXU-401 to GRXU-402, updating the top bar's fill", async () => {
    const store = await openApp(fakeLocalStorage());
    const [, moved] = grxu401Refs(store);
    expect(store.getState().allocateJob(moved, "GRXU-402")).toBe(true);
    expect(grxu401Refs(store)).not.toContain(moved);
    expect(Math.round(deriveKpis(store.getState().depot).nextSailing!.fillPct)).toBe(45); // 25.0 of 56 m³
  });

  it("drags a job back to the ready list, and refuses a drop that doesn't fit", async () => {
    const store = await openApp(fakeLocalStorage());
    const [first] = grxu401Refs(store);
    expect(store.getState().releaseJob(first)).toBe(true);
    expect(store.getState().depot.jobs.find((j) => j.ref === first)!.status).toBe("in-warehouse");
    const four = store.getState().depot.jobs.find((j) => j.status === "in-warehouse" && j.vaultCount === 4 && j.ref !== first)!;
    store.getState().allocateJob(first, "GRXU-401");
    const before = store.getState().depot;
    expect(store.getState().allocateJob(four.ref, "GRXU-401")).toBe(false);
    expect(store.getState().depot).toBe(before);
  });
});

describe("selection in 3D", () => {
  it("rings a clicked container and makes it the Load Planner's tab; a click on empty ground clears it", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().select({ kind: "container", containerId: "GRXU-403" });
    expect(store.getState().ui.selected).toEqual({ kind: "container", containerId: "GRXU-403" });
    expect(store.getState().ui.plannerContainerId).toBe("GRXU-403");
    store.getState().select({ kind: "truck", truckId: "T2" });
    expect(store.getState().ui.plannerContainerId).toBe("GRXU-403");
    store.getState().select(null);
    expect(store.getState().ui.selected).toBeNull();
  });

  it("keeps the selection across camera presets, and clears it on Reset demo", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().select({ kind: "forklift" });
    store.getState().setPreset("sea");
    expect(store.getState().ui.selected).toEqual({ kind: "forklift" });
    store.getState().resetDemo();
    expect(store.getState().ui.selected).toBeNull();
  });
});

describe("load & seal", () => {
  const grxu401Vaults = () => {
    const seed = generateSeed();
    const refs = new Set(seed.jobs.filter((j) => j.containerId === "GRXU-401").map((j) => j.ref));
    return seed.vaults.filter((v) => refs.has(v.jobRef));
  };

  it("seals GRXU-401, freeing its rack slots, and sends the forklift from those slots to the bay's first spot", async () => {
    const store = await openApp(fakeLocalStorage());
    expect(store.getState().loadAndSeal("GRXU-401")).toBe(true);
    const { depot, ui } = store.getState();
    expect(depot.containers.find((c) => c.id === "GRXU-401")!.status).toBe("loaded");
    expect(deriveKpis(depot).vaultsInStore).toBe(280);
    expect(ui.loading).toEqual({
      containerId: "GRXU-401",
      spot: 0,
      vaults: grxu401Vaults().map((v, i) => ({
        vaultId: v.id,
        slotId: (v.location as { slotId: string }).slotId,
        position: i + 1,
      })),
    });
    store.getState().finishLoading();
    expect(store.getState().ui.loading).toBeNull();
  });

  it("refuses once the cut-off has passed, leaving the depot as it was", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().advanceClock(2 * 24 * 60 + 6 * 60); // Wed 13:00
    const before = store.getState().depot;
    expect(store.getState().loadAndSeal("GRXU-401")).toBe(false);
    expect(store.getState().depot).toBe(before);
    expect(store.getState().ui.loading).toBeNull();
  });

  it("won't start a second Load & seal while the forklift is busy", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().loadAndSeal("GRXU-401");
    const before = store.getState().depot;
    expect(store.getState().loadAndSeal("GRXU-402")).toBe(false);
    expect(store.getState().depot).toBe(before);
    expect(store.getState().ui.loading?.containerId).toBe("GRXU-401");
  });

  it("lets the forklift finish at once when a sailing leaves while it is loading", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().loadAndSeal("GRXU-401");
    store.getState().advanceClock(60);
    expect(store.getState().ui.loading).not.toBeNull();
    store.getState().skipDay();
    store.getState().advanceClock(5 * 24 * 60); // past Sat 13:00
    expect(store.getState().ui.loading).toBeNull();
  });

  it("stops the forklift on Reset demo", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().loadAndSeal("GRXU-401");
    store.getState().resetDemo();
    expect(store.getState().ui.loading).toBeNull();
  });

  it("after sail time, GRXU-401 is at sea and a new open container is in the bay", async () => {
    const store = await openApp(fakeLocalStorage());
    store.getState().loadAndSeal("GRXU-401");
    store.getState().advanceClock(6 * 24 * 60); // Sun 11 Oct 07:00
    const { depot } = store.getState();
    expect(depot.containers.find((c) => c.id === "GRXU-401")!.status).toBe("sailed");
    expect(onTheWater(depot).map((v) => v.containerId)).toContain("GRXU-401");
    expect(upcomingContainers(depot).map(({ container }) => [container.id, container.status])).toEqual([
      ["GRXU-402", "open"],
      ["GRXU-403", "open"],
      ["GRXU-404", "open"],
      ["GRXU-405", "open"],
    ]);
  });
});
