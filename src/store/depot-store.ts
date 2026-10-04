import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { generateSeed } from "@/data/seed";
import type { AlertTarget } from "@/domain/alerts";
import { assignTruck, scheduleCollection, unscheduleCollection } from "@/domain/scheduling";
import type { SearchTarget } from "@/domain/search";
import { advance, type SimEvent } from "@/domain/sim";
import type { CrewId, DepotState, SimTime, TruckId } from "@/domain/types";
import type { VaultColourMode } from "@/domain/warehouse";

/** Bump the version when `DepotState` changes shape; older saves are re-seeded. */
const STORAGE_VERSION = 1;
export const STORAGE_KEY = `grx-relo-depot:v${STORAGE_VERSION}`;

/** Sidebar camera presets; each one flies the camera to an area, never changes route (PRD §5). */
export type Preset = "overview" | "warehouse" | "yard" | "load-planner" | "sea";

/** Sidebar items that open a frosted-glass panel over the current camera view (PRD §5.1). */
export type Panel = "crews" | "jobs";

/** A search result the camera can fly to and highlight. */
export type FlyTarget = Extract<SearchTarget, { kind: "vaults" | "container" }>;

/** Sim minutes per real second (PRD §6.6). */
export const SIM_SPEEDS = [1, 10, 60] as const;
export type SimSpeed = (typeof SIM_SPEEDS)[number];

export interface DepotStore {
  depot: DepotState;
  ui: {
    activePreset: Preset;
    /** The panel open over the scene, if any. */
    panel: Panel | null;
    /** The job whose detail the Jobs panel shows; null shows the list. */
    openJobRef: string | null;
    selectedVaultId: string | null;
    /** The search result the camera last flew to; a new object on every pick, so picking it again flies again. */
    flyTo: { target: FlyTarget } | null;
    vaultColourMode: VaultColourMode;
    /** Camera zoom, 0 (farthest) to 1 (closest); null until the camera rig first reports it. */
    zoom: number | null;
  };
  clock: { playing: boolean; speed: SimSpeed };
  /** Flies to a camera preset, closing any panel. */
  setPreset: (preset: Preset) => void;
  openPanel: (panel: Panel) => void;
  closePanel: () => void;
  /** Opens a job's detail in the Jobs panel; null goes back to the job list. */
  openJob: (ref: string | null) => void;
  /**
   * Takes the user to a picked search result or alert: flies the camera there,
   * opens the job if it has no place in 3D, or opens the crew board.
   */
  goTo: (target: AlertTarget) => void;
  /** The vault clicked in 3D, whose job card is open (in the Warehouse view); null closes it. */
  selectVault: (vaultId: string | null) => void;
  setVaultColourMode: (mode: VaultColourMode) => void;
  setZoom: (zoom: number) => void;
  /** Crew board (PRD §6.1): drops a job on a crew's day (midnight); false if it can't go there. */
  scheduleCollection: (jobRef: string, crewId: CrewId, day: SimTime) => boolean;
  /** Takes a job off the crew board, back to the tray. */
  unscheduleCollection: (jobRef: string) => boolean;
  /** Puts a scheduled collection on another truck; false once it has started. */
  assignTruck: (jobRef: string, truckId: TruckId) => boolean;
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
const INITIAL_UI: DepotStore["ui"] = {
  activePreset: "overview",
  panel: null,
  openJobRef: null,
  selectedVaultId: null,
  flyTo: null,
  vaultColourMode: "status",
  zoom: null,
};

/** What is saved: the depot, and the clock speed. The clock always reopens paused. */
type Persisted = { depot: DepotState; clock: { speed: SimSpeed } };

/**
 * The app's single store. Hydration is manual (`store.persist.rehydrate()`),
 * so server and first client render both show the seed.
 */
export function createDepotStore(storage: StateStorage) {
  return createStore<DepotStore>()(
    persist(
      (set, get) => {
        /** Applies a depot rule; one that refuses (e.g. a collection that has started) leaves the depot as it was. */
        const edit = (rule: (depot: DepotState) => DepotState) => {
          try {
            set({ depot: rule(get().depot) });
            return true;
          } catch {
            return false;
          }
        };
        return {
          depot: generateSeed(),
          ui: INITIAL_UI,
          clock: INITIAL_CLOCK,
          // The job card lives in the Warehouse preset; leaving it closes the card and its highlight.
          setPreset: (preset) =>
            set((s) => ({
              ui: {
                ...s.ui,
                activePreset: preset,
                panel: null,
                selectedVaultId: preset === "warehouse" ? s.ui.selectedVaultId : null,
                flyTo: null,
              },
            })),
          openPanel: (panel) => set((s) => ({ ui: { ...s.ui, panel, openJobRef: null } })),
          closePanel: () => set((s) => ({ ui: { ...s.ui, panel: null, openJobRef: null } })),
          openJob: (ref) => set((s) => ({ ui: { ...s.ui, panel: "jobs", openJobRef: ref } })),
          goTo: (target) => {
            const { setPreset, openJob } = get();
            switch (target.kind) {
              case "job":
                return openJob(target.jobRef);
              case "crew-board":
                return get().openPanel("crews");
              case "sea":
                return setPreset("sea");
              case "vaults":
                setPreset("warehouse");
                return set((s) => ({ ui: { ...s.ui, selectedVaultId: target.vaultId, flyTo: { target } } }));
              case "container":
                setPreset("load-planner");
                return set((s) => ({ ui: { ...s.ui, flyTo: { target } } }));
            }
          },
          // Already in the Warehouse view, a click keeps the camera where it is, even on a search result.
          selectVault: (vaultId) => {
            if (vaultId && get().ui.activePreset !== "warehouse") get().setPreset("warehouse");
            set((s) => ({ ui: { ...s.ui, selectedVaultId: vaultId } }));
          },
          setVaultColourMode: (mode) => set((s) => ({ ui: { ...s.ui, vaultColourMode: mode } })),
          setZoom: (zoom) => set((s) => ({ ui: { ...s.ui, zoom: Math.min(1, Math.max(0, zoom)) } })),
          scheduleCollection: (jobRef, crewId, day) => edit((d) => scheduleCollection(d, jobRef, crewId, day)),
          unscheduleCollection: (jobRef) => edit((d) => unscheduleCollection(d, jobRef)),
          assignTruck: (jobRef, truckId) => edit((d) => assignTruck(d, jobRef, truckId)),
          play: () => set((s) => ({ clock: { ...s.clock, playing: true } })),
          pause: () => set((s) => ({ clock: { ...s.clock, playing: false } })),
          setSpeed: (speed) => set((s) => ({ clock: { ...s.clock, speed } })),
          advanceClock: (minutes) => {
            const { state, events } = advance(get().depot, minutes);
            set({ depot: state });
            return events;
          },
          skipDay: () => get().advanceClock(24 * 60),
          resetDemo: () =>
            set((s) => ({ depot: generateSeed(), clock: INITIAL_CLOCK, ui: { ...s.ui, selectedVaultId: null } })),
        };
      },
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
