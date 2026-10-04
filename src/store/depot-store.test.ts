import { describe, expect, it } from "vitest";
import { generateSeed } from "@/data/seed";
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
