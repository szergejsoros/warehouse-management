# Demo walk-through (PRD §8)

Walked in Chrome against `pnpm build && pnpm start`, driven by Playwright, on 4 Oct 2026.

| # | Criterion | Result |
|---|---|---|
| 1 | HUD first, 3D fades in; top bar 287/400 · 14 · 78% · 2d 6h | Pass |
| 2 | GRX-24132 dropped on Crew B, Tue 6 Oct; switching it to T1 shows "GX21 RLO double-booked" and a conflict alert | Pass |
| 3 | Play at 60×: T1 leaves and returns; Inbound at dock grows from 2 to 5 jobs by 17:45 | Pass |
| 4 | Receive GRX-24116: 3 vaults animate into the racks; 287 → 290/400 | Pass |
| 5 | Suggest load: GRXU-401 at 90%, 8/8 positions, 6,005/26,500 kg; dragging a job to GRXU-402 moves 401 from 90% to 57% and 402 from 31% to 64% | Pass |
| 6 | Load & seal plays the forklift run; after Sat 10 Oct 13:00 GRXU-401 is on the sea map | Pass |
| 7 | Clicking a vault opens its job; searching "Theo Phillips" flies to GRX-24089's vaults | Pass |
| 8 | Reload keeps the state; Reset demo restores the seed | Pass |

Also checked:
- No horizontal scroll at 1280 px.
- No console errors. The only warning is three.js's `THREE.Clock` deprecation, which comes from inside @react-three/fiber.
- `pnpm test` (278 tests) and `pnpm build` pass.
- Idle rendering: 0 WebGL draw calls over 2 s on every preset once the camera has settled. With the clock playing at 60× and a truck on the road there are about 16,000 draw calls over 2 s; after pausing there are 0. The canvas uses `frameloop="demand"`, and the camera rig lands on its destination once it is within 2 cm, instead of damping for seconds.
- `dpr` is capped at [1, 2].
- GLB preloading doesn't apply: every model (racks, trucks, forklift, containers) is built in code, so there are no assets to preload.

## Screenshots (1440 × 900)

Compare these against `screenshots/`.

| Overview | Warehouse | Yard / Fleet |
|---|---|---|
| ![](overview.png) | ![](warehouse.png) | ![](yard-fleet.png) |

| Load Planner | Sea tracking | Load & seal (1280) |
|---|---|---|
| ![](load-planner.png) | ![](sea-tracking.png) | ![](load-and-seal.png) |

`loading-skeleton.png` shows the page before any JavaScript runs: skeleton cards over the static isometric placeholder.
