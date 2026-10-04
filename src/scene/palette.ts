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
};

/** Vault colours, shared by the 3D vaults and the legend so they always agree. WebGL needs literal hex, not CSS tokens. */
export const TINT_COLOUR: Record<VaultTint, string> = {
  stored: "#e6d4b2",
  unallocated: "#e6d4b2",
  allocated: "#69c3f2",
  quarantine: "#ee4b4b",
  "next-sailing": "#8e8cf5",
  "following-sailing": "#69c3f2",
};

/** The clicked vault's job stands out in deep indigo. */
export const SELECTED_COLOUR = "#3a38a8";
