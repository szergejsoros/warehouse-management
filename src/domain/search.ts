import { upcomingContainers } from "./kpis";
import { locationLabel } from "./warehouse";
import { CONTAINER_STATUS_LABEL, type Container, type DepotState, type Job, type Vault } from "./types";

/** The container bay holds the next four sailings' containers (PRD §5). */
export const BAY_SPOTS = 4;

/** The top bar's results list stays short enough to scan. */
const MAX_RESULTS = 8;

/** Where picking a search result takes the user (PRD §5, top bar search). */
export type SearchTarget =
  /** Fly to the job's vaults in the racks and highlight them; `vaultId` is the one to inspect. */
  | { kind: "vaults"; jobRef: string; vaultId: string; slotIds: string[] }
  /** Fly to a container standing in the bay; spot 0 holds the next sailing's. */
  | { kind: "container"; containerId: string; spot: number }
  /** The goods have left the depot: show sea tracking. */
  | { kind: "sea" }
  /** Nothing of the job's is in the depot to fly to: open its detail. */
  | { kind: "job"; jobRef: string };

export interface SearchResult {
  kind: "customer" | "job" | "vault" | "container";
  title: string;
  subtitle: string;
  target: SearchTarget;
}

/** Where a job's goods are in the 3D world. */
export function locateJob(state: DepotState, job: Job): SearchTarget {
  const stored = state.vaults.flatMap((v) =>
    v.jobRef === job.ref && v.location.kind === "slot" ? [{ id: v.id, slotId: v.location.slotId }] : [],
  );
  if (stored.length > 0) {
    return { kind: "vaults", jobRef: job.ref, vaultId: stored[0].id, slotIds: stored.map((v) => v.slotId) };
  }
  const container = job.containerId && state.containers.find((c) => c.id === job.containerId);
  return container && (job.status === "loaded" || job.status === "sailed")
    ? locateContainer(state, container)
    : { kind: "job", jobRef: job.ref };
}

/** Where a container is: on its spot in the bay, or at sea. */
export function locateContainer(state: DepotState, container: Container): SearchTarget {
  const spot = upcomingContainers(state).findIndex((c) => c.container.id === container.id);
  return spot >= 0 && spot < BAY_SPOTS ? { kind: "container", containerId: container.id, spot } : { kind: "sea" };
}

/** Where a single vault is; one in the racks is inspected on its own. */
function locateVault(state: DepotState, vault: Vault, job: Job): SearchTarget {
  const target = locateJob(state, job);
  return target.kind === "vaults" && vault.location.kind === "slot" ? { ...target, vaultId: vault.id } : target;
}

/**
 * Customers, jobs, containers and vaults matching `query` anywhere in a name,
 * job ref, container ref, vault id or slot id, case-insensitively, in that order.
 */
export function searchDepot(state: DepotState, query: string): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const matches = (text: string) => text.toLowerCase().includes(q);
  const jobs = new Map(state.jobs.map((j) => [j.ref, j]));

  return [
    ...state.jobs
      .filter((j) => matches(j.customer))
      .map((j): SearchResult => ({ kind: "customer", title: j.customer, subtitle: j.ref, target: locateJob(state, j) })),
    ...state.jobs
      .filter((j) => matches(j.ref))
      .map((j): SearchResult => ({ kind: "job", title: j.ref, subtitle: j.customer, target: locateJob(state, j) })),
    ...state.containers
      .filter((c) => matches(c.id))
      .map((c): SearchResult => ({ kind: "container", title: c.id, subtitle: `${c.type} · ${CONTAINER_STATUS_LABEL[c.status]}`, target: locateContainer(state, c) })),
    // A query that matches the job ref already found the job; list single vaults only for narrower ones.
    ...state.vaults
      .filter((v) => !matches(v.jobRef) && (matches(v.id) || matches(locationLabel(v.location))))
      .map((v): SearchResult => {
        const job = jobs.get(v.jobRef)!;
        return {
          kind: "vault",
          title: v.id,
          subtitle: `${locationLabel(v.location)} · ${job.customer}`,
          target: locateVault(state, v, job),
        };
      }),
  ].slice(0, MAX_RESULTS);
}
