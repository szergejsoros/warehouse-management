import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { generateSeed } from "@/data/seed";
import type { DepotState } from "@/domain/types";

/** Bump the version when `DepotState` changes shape; older saves are re-seeded. */
const STORAGE_VERSION = 1;
export const STORAGE_KEY = `grx-relo-depot:v${STORAGE_VERSION}`;

/** Sidebar items; each one is a camera preset, never a route (PRD §5). */
export type Preset = "overview" | "warehouse" | "yard" | "load-planner" | "sea" | "crews" | "jobs";

export interface DepotStore {
  depot: DepotState;
  ui: { activePreset: Preset };
  setPreset: (preset: Preset) => void;
  resetDemo: () => void;
}

export type DepotStoreApi = ReturnType<typeof createDepotStore>;

/**
 * The app's single store. Only `depot` is persisted. Hydration is manual
 * (`store.persist.rehydrate()`), so server and first client render both show the seed.
 */
export function createDepotStore(storage: StateStorage) {
  return createStore<DepotStore>()(
    persist(
      (set) => ({
        depot: generateSeed(),
        ui: { activePreset: "overview" },
        setPreset: (preset) => set({ ui: { activePreset: preset } }),
        resetDemo: () => set({ depot: generateSeed() }),
      }),
      {
        name: STORAGE_KEY,
        version: STORAGE_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: (s) => ({ depot: s.depot }),
        migrate: () => ({ depot: generateSeed() }),
        skipHydration: true,
      },
    ),
  );
}
