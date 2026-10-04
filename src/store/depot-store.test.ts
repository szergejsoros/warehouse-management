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
