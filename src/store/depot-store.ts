import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { generateSeed } from "@/data/seed";
import { advance, type SimEvent } from "@/domain/sim";
import type { DepotState } from "@/domain/types";

/** Bump the version when `DepotState` changes shape; older saves are re-seeded. */
const STORAGE_VERSION = 1;
export const STORAGE_KEY = `grx-relo-depot:v${STORAGE_VERSION}`;

/** Sidebar items; each one is a camera preset, never a route (PRD §5). */
export type Preset = "overview" | "warehouse" | "yard" | "load-planner" | "sea" | "crews" | "jobs";

/** Sim minutes per real second (PRD §6.6). */
export const SIM_SPEEDS = [1, 10, 60] as const;
export type SimSpeed = (typeof SIM_SPEEDS)[number];

export interface DepotStore {
  depot: DepotState;
  ui: { activePreset: Preset };
  clock: { playing: boolean; speed: SimSpeed };
  setPreset: (preset: Preset) => void;
  play: () => void;
  pause: () => void;
  setSpeed: (speed: SimSpeed) => void;
  /** Moves the sim clock forward and returns the scheduled moments it passed. */
  advanceClock: (minutes: number) => SimEvent[];
  skipDay: () => SimEvent[];
  resetDemo: () => void;
}

export type DepotStoreApi = ReturnType<typeof createDepotStore>;

const INITIAL_CLOCK: DepotStore["clock"] = { playing: false, speed: 1 };

/** What is saved: the depot, and the clock speed. The clock always reopens paused. */
type Persisted = { depot: DepotState; clock: { speed: SimSpeed } };

/**
 * The app's single store. Hydration is manual (`store.persist.rehydrate()`),
 * so server and first client render both show the seed.
 */
export function createDepotStore(storage: StateStorage) {
  return createStore<DepotStore>()(
    persist(
      (set, get) => ({
        depot: generateSeed(),
        ui: { activePreset: "overview" },
        clock: INITIAL_CLOCK,
        setPreset: (preset) => set({ ui: { activePreset: preset } }),
        play: () => set((s) => ({ clock: { ...s.clock, playing: true } })),
        pause: () => set((s) => ({ clock: { ...s.clock, playing: false } })),
        setSpeed: (speed) => set((s) => ({ clock: { ...s.clock, speed } })),
        advanceClock: (minutes) => {
          const { state, events } = advance(get().depot, minutes);
          set({ depot: state });
          return events;
        },
        skipDay: () => get().advanceClock(24 * 60),
        resetDemo: () => set({ depot: generateSeed(), clock: INITIAL_CLOCK }),
      }),
      {
        name: STORAGE_KEY,
        version: STORAGE_VERSION,
        storage: createJSONStorage(() => storage),
        partialize: (s): Persisted => ({ depot: s.depot, clock: { speed: s.clock.speed } }),
        merge: (saved, current) => {
          const { depot, clock } = (saved ?? {}) as Partial<Persisted>;
          const speed = SIM_SPEEDS.find((s) => s === clock?.speed) ?? current.clock.speed;
          return { ...current, depot: depot ?? current.depot, clock: { ...current.clock, speed } };
        },
        migrate: () => ({ depot: generateSeed() }),
        skipHydration: true,
      },
    ),
  );
}
