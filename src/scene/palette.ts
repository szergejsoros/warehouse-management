import type { VaultTint } from "@/domain/warehouse";

/** Pale low-poly palette of the 3D world (PRD §5), matching the iso placeholder. */
export const PALETTE = {
  canvas: "#e8e9f2",
  plate: "#f3f4f9",
  floor: "#fafafd",
  wall: "#ffffff",
  /** The sawn top of a cut-away wall. */
  cut: "#b4b6d4",
  trim: "#8e8cf5",
  upright: "#b9bdd6",
  beam: "#8e8cf5",
  quarantine: "#f6b8b8",
  yard: "#e4e6f1",
  road: "#d3d6e6",
  marking: "#ffffff",
  lawn: "#e4f0e2",
  foliage: "#a8d5ae",
  foliageDark: "#8cc39a",
  trunk: "#c9b79c",
  truckCab: "#8e8cf5",
  truckBody: "#ffffff",
  tyre: "#4a4c63",
  fence: "#c4c7dd",
  dockFree: "#8bcb2e",
  dockBusy: "#f58a3c",
  barrier: "#ee4b4b",
  water: "#bfd2ef",
  waterDeep: "#a9c2ea",
  hull: "#5653c9",
  hullBand: "#ffffff",
  bridgeGlass: "#3d4060",
};

/** Vault colours, shared by the 3D vaults and the legend so they always agree. WebGL needs literal hex, not CSS tokens. */
export const TINT_COLOUR: Record<VaultTint, string> = {
  stored: "#e6d4b2",
  unallocated: "#e6d4b2",
  allocated: "#69c3f2",
  quarantine: "#ee4b4b",
  "next-sailing": "#8e8cf5",
  "following-sailing": "#69c3f2",
  "third-sailing": "#f2a65a",
  "fourth-sailing": "#4fbf9f",
};

/** Containers take their sailing's colour from the "by sailing" vault key, so the bay and racks agree. */
export const CONTAINER_COLOUR = [
  TINT_COLOUR["next-sailing"],
  TINT_COLOUR["following-sailing"],
  TINT_COLOUR["third-sailing"],
  TINT_COLOUR["fourth-sailing"],
] as const;

/** The halo around allocated vaults in the racks: a lighter take on the allocated tint. */
export const GLOW_COLOUR = "#7fd4ff";

/** The clicked vault's job stands out in deep indigo. */
export const SELECTED_COLOUR = "#3a38a8";

/** The strategy-game selection ring and its info tag's accent: a brighter take on the periwinkle trim. */
export const SELECTION_COLOUR = "#6b63ff";
