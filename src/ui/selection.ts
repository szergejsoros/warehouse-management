import { fillStats } from "@/domain/consolidation";
import { truckPhase, type TruckPhase } from "@/domain/fleet";
import { upcomingContainers } from "@/domain/kpis";
import { DESTINATION, onTheWater } from "@/domain/sea";
import { CONTAINER_STATUS_LABEL, type DepotState, type TruckId } from "@/domain/types";
import { formatCountdown, formatNumber, formatSimDay, formatSimTime, plural } from "./format";

/** Something clicked in 3D, strategy-game style: it gets a selection ring and an info tag. */
export type Selection =
  | { kind: "ship"; containerId: string }
  | { kind: "container"; containerId: string }
  | { kind: "truck"; truckId: TruckId }
  | { kind: "forklift" };

/** What a selection's info tag says: a title, a muted subtitle and a few label–value rows. */
export interface SelectionInfo {
  title: string;
  subtitle: string;
  rows: [label: string, value: string][];
}

/** Where a truck is, in step with the 3D trip. */
export function whereabouts(phase: TruckPhase): string {
  switch (phase.kind) {
    case "in-yard":
      return "In the yard";
    case "leaving":
      return "Leaving the yard";
    case "out":
      return `Out · back ${formatSimTime(phase.run.end)}`;
    case "returning":
      return "Returning";
    case "at-dock":
      return `Unloading at dock ${phase.dock}`;
    case "reparking":
      return "Parking";
  }
}

/**
 * The info tag for `selection`, or null once it is gone from the scene (a ship
 * that has arrived, a container that has sailed). `loading` is the container
 * the forklift is loading, if any.
 */
export function selectionInfo(state: DepotState, selection: Selection, loading: string | null = null): SelectionInfo | null {
  switch (selection.kind) {
    case "ship": {
      const voyage = onTheWater(state).find((v) => v.containerId === selection.containerId);
      if (!voyage) return null;
      return {
        title: `${voyage.vessel} · ${voyage.voyage}`,
        subtitle: `${voyage.containerId} → ${DESTINATION.port}, ${DESTINATION.country}`,
        rows: [
          [`ETA ${DESTINATION.port}`, formatSimDay(voyage.etaAt)],
          ["Arrives in", formatCountdown(voyage.etaAt - state.simTime)],
          ["Sailed", `${Math.round(voyage.progress * 100)}% of the passage`],
        ],
      };
    }
    case "container": {
      const inBay = upcomingContainers(state).find((c) => c.container.id === selection.containerId);
      if (!inBay) return null;
      const { container, sailing } = inBay;
      const fill = fillStats(state, container.id);
      return {
        title: container.id,
        subtitle: `${sailing.vessel} · sails ${formatSimDay(sailing.sailsAt)}`,
        rows: [
          ["Fill", `${Math.round(fill.fillPct)}% · ${fill.positionsUsed}/${container.positions} positions`],
          ["Weight", `${formatNumber(fill.grossKg)} / ${formatNumber(container.maxPayloadKg)} kg`],
          container.status !== "open"
            ? ["Status", CONTAINER_STATUS_LABEL[container.status]]
            : container.cutoffMissed
              ? ["Cut-off", "missed"]
              : ["Cut-off in", formatCountdown(sailing.cutoffAt - state.simTime)],
        ],
      };
    }
    case "truck": {
      const truck = state.trucks.find((t) => t.id === selection.truckId);
      if (!truck) return null;
      const phase = truckPhase(state, truck.id);
      return {
        title: `${truck.id} · ${truck.reg}`,
        subtitle: `${truck.kind} box truck · ${formatNumber(truck.capacityM3)} m³`,
        rows: [
          ["Status", whereabouts(phase)],
          ...(phase.kind === "in-yard" ? [] : [["Job", `${phase.run.customer} · ${phase.run.suburb}`] as [string, string]]),
        ],
      };
    }
    case "forklift": {
      const container = loading ? state.containers.find((c) => c.id === loading) : undefined;
      const vaults = container ? state.vaults.filter((v) => v.location.kind === "container" && v.location.containerId === container.id).length : 0;
      return {
        title: "Yard forklift",
        subtitle: "Container bay",
        rows: container ? [["Status", `Loading ${container.id}`], ["Load", plural(vaults, "vault")]] : [["Status", "Idle"]],
      };
    }
  }
}
