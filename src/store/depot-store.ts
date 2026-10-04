import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { generateSeed } from "@/data/seed";
import type { AlertTarget } from "@/domain/alerts";
import { allocateJob, loadAndSeal, releaseJob, suggestLoad } from "@/domain/consolidation";
import { dockStatus } from "@/domain/fleet";
import { upcomingContainers } from "@/domain/kpis";
import { BAY_SPOTS } from "@/domain/search";
import {
  pickSlot,
  planReceiving,
  quarantineVault,
  receiveJob,
  setNote,
  setVaultCount,
  type ReceivingPlan,
} from "@/domain/receiving";
import { assignTruck, scheduleCollection, unscheduleCollection } from "@/domain/scheduling";
import type { SearchTarget } from "@/domain/search";
import { advance, type SimEvent } from "@/domain/sim";
import type { CrewId, DepotState, SimTime, TruckId } from "@/domain/types";
import type { VaultColourMode } from "@/domain/warehouse";
import type { Selection } from "@/ui/selection";

/** Bump the version when `DepotState` changes shape; older saves are re-seeded. */
const STORAGE_VERSION = 2;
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

/** The Receive flow under way (PRD §6.2): its plan, and the vault a slot clicked in 3D goes to. */
export interface Receiving {
  plan: ReceivingPlan;
  activeVault: number;
}

/** A Load & seal the forklift is playing out: which vault goes from which slot to which position of the container on `spot`. */
export interface Loading {
  containerId: string;
  spot: number;
  vaults: { vaultId: string; slotId: string; position: number }[];
}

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
    /** The Receive flow, while one is open over the Warehouse view. */
    receiving: Receiving | null;
    /** Vaults just received, which the 3D carries in from their dock; a new object on every receipt. */
    arrival: { vaultIds: string[]; dock: number } | null;
    /** The container the Load Planner shows; null is whichever container sails next. */
    plannerContainerId: string | null;
    /** The Load & seal the forklift is playing out; a new object on every seal, null once it is done. */
    loading: Loading | null;
    /** The ship, container, truck or forklift clicked in 3D, ringed with its info tag. */
    selected: Selection | null;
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
  /** Opens the Receive flow for a collected job over the Warehouse view; does nothing for any other job. */
  startReceiving: (jobRef: string) => void;
  setReceivingCount: (count: number) => void;
  setReceivingNote: (note: string) => void;
  /** Routes a vault to quarantine or back to the racks; false if it can't (no note, no free bay). */
  setReceivingQuarantine: (vault: number, on: boolean) => boolean;
  /** Picks which vault the next slot clicked in 3D goes to. */
  selectReceivingVault: (vault: number) => void;
  /** Re-assigns the active vault to a clicked slot and moves on to the next vault; false if the slot is occupied. */
  pickReceivingSlot: (slotId: string) => boolean;
  /** Receives the job as planned; false if the plan no longer fits the depot. */
  confirmReceiving: () => boolean;
  cancelReceiving: () => void;
  selectPlannerContainer: (containerId: string) => void;
  /** Rings a ship, container, truck or forklift clicked in 3D; a container also becomes the Load Planner's tab. Null clears it. */
  select: (selection: Selection | null) => void;
  /** Load Planner (PRD §6.3): tops a container up with the oldest ready jobs that fit. */
  suggestLoad: (containerId: string) => boolean;
  /** Drops a job on a container, from the ready list or the other container; false if it can't go there. */
  allocateJob: (jobRef: string, containerId: string) => boolean;
  /** Drops an allocated job back on the ready list. */
  releaseJob: (jobRef: string) => boolean;
  /** Loads a container's allocated vaults and seals it, setting the forklift off; false if it can't (e.g. after cut-off). */
  loadAndSeal: (containerId: string) => boolean;
  /** The forklift has set the last vault down. */
  finishLoading: () => void;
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
  receiving: null,
  arrival: null,
  plannerContainerId: null,
  loading: null,
  selected: null,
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
        /** Applies an edit to the open Receive flow; false if there is none or a receiving rule refuses it. */
        const editReceiving = (change: (r: Receiving, depot: DepotState) => Receiving) => {
          const { receiving } = get().ui;
          if (!receiving) return false;
          try {
            const { plan, activeVault } = change(receiving, get().depot);
            // Fewer vaults can leave the active one behind.
            const next = { plan, activeVault: Math.min(activeVault, plan.slots.length - 1) };
            set((s) => ({ ui: { ...s.ui, receiving: next } }));
            return true;
          } catch {
            return false;
          }
        };
        const editPlan = (change: (plan: ReceivingPlan, depot: DepotState) => ReceivingPlan) =>
          editReceiving((r, depot) => ({ ...r, plan: change(r.plan, depot) }));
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
                receiving: preset === "warehouse" ? s.ui.receiving : null,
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
          startReceiving: (jobRef) => {
            let plan: ReceivingPlan;
            try {
              plan = planReceiving(get().depot, jobRef);
            } catch {
              return;
            }
            get().setPreset("warehouse");
            set((s) => ({ ui: { ...s.ui, selectedVaultId: null, receiving: { plan, activeVault: 0 } } }));
          },
          setReceivingCount: (count) => void editPlan((plan, depot) => setVaultCount(depot, plan, count)),
          setReceivingNote: (note) => void editPlan((plan, depot) => setNote(depot, plan, note)),
          setReceivingQuarantine: (vault, on) => editPlan((plan, depot) => quarantineVault(depot, plan, vault, on)),
          selectReceivingVault: (vault) => void editReceiving((r) => ({ ...r, activeVault: vault })),
          pickReceivingSlot: (slotId) =>
            editReceiving(({ plan, activeVault }, depot) => ({
              plan: pickSlot(depot, plan, activeVault, slotId),
              activeVault: (activeVault + 1) % plan.slots.length,
            })),
          confirmReceiving: () => {
            const { receiving } = get().ui;
            if (!receiving) return false;
            const { depot } = get();
            const { jobRef } = receiving.plan;
            let received: DepotState;
            try {
              received = receiveJob(depot, receiving.plan);
            } catch {
              return false;
            }
            // A job queued behind both docks is unloaded at dock 1.
            const dock = dockStatus(depot).docks.find((d) => d.job?.ref === jobRef)?.dock ?? 1;
            const vaultIds = received.vaults.filter((v) => v.jobRef === jobRef).map((v) => v.id);
            // One update, so the 3D never draws the new vaults in their slots before they set off.
            set((s) => ({ depot: received, ui: { ...s.ui, receiving: null, arrival: { vaultIds, dock } } }));
            return true;
          },
          cancelReceiving: () => set((s) => ({ ui: { ...s.ui, receiving: null } })),
          selectPlannerContainer: (containerId) => set((s) => ({ ui: { ...s.ui, plannerContainerId: containerId } })),
          select: (selected) =>
            set((s) => ({
              ui: {
                ...s.ui,
                selected,
                plannerContainerId: selected?.kind === "container" ? selected.containerId : s.ui.plannerContainerId,
              },
            })),
          suggestLoad: (containerId) => edit((d) => suggestLoad(d, containerId)),
          allocateJob: (jobRef, containerId) => edit((d) => allocateJob(d, jobRef, containerId)),
          releaseJob: (jobRef) => edit((d) => releaseJob(d, jobRef)),
          loadAndSeal: (containerId) => {
            const { depot } = get();
            // One forklift: a second seal waits until it has set the last vault down.
            if (get().ui.loading) return false;
            let sealed: DepotState;
            try {
              sealed = loadAndSeal(depot, containerId);
            } catch {
              return false;
            }
            const spot = upcomingContainers(depot).findIndex((c) => c.container.id === containerId);
            if (spot < 0 || spot >= BAY_SPOTS) {
              // Not standing in the bay: nothing for the forklift to drive to.
              set({ depot: sealed });
              return true;
            }
            const vaults = depot.vaults.flatMap((before) => {
              const after = sealed.vaults.find((v) => v.id === before.id)!;
              return before.location.kind === "slot" && after.location.kind === "container"
                ? [{ vaultId: before.id, slotId: before.location.slotId, position: after.location.position }]
                : [];
            });
            // One update, so the 3D never draws the vaults in the container before the forklift fetches them.
            set((s) => ({ depot: sealed, ui: { ...s.ui, loading: { containerId, spot, vaults } } }));
            return true;
          },
          finishLoading: () => set((s) => ({ ui: { ...s.ui, loading: null } })),
          play: () => set((s) => ({ clock: { ...s.clock, playing: true } })),
          pause: () => set((s) => ({ clock: { ...s.clock, playing: false } })),
          setSpeed: (speed) => set((s) => ({ clock: { ...s.clock, speed } })),
          advanceClock: (minutes) => {
            const { state, events } = advance(get().depot, minutes);
            // A sailing moves the bay along, so the forklift's spot is no longer its container's: it finishes at once.
            const sailed = events.some((e) => e.type === "sailing");
            set((s) => ({ depot: state, ui: sailed ? { ...s.ui, loading: null } : s.ui }));
            return events;
          },
          skipDay: () => get().advanceClock(24 * 60),
          resetDemo: () =>
            set((s) => ({ depot: generateSeed(), clock: INITIAL_CLOCK, ui: { ...s.ui, selectedVaultId: null, receiving: null, arrival: null, loading: null, selected: null } })),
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
